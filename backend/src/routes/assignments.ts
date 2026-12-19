import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, sql, type SQL } from "drizzle-orm";
import { Router } from "express";
import { db } from "../db/client.js";
import { assignmentEvents, assignmentPeople, assignments, teamPeople } from "../db/schema.js";
import { authUsers } from "../db/auth-schema.js";
import {
  assignmentListQuerySchema,
  assignmentParamsSchema,
  assignmentTeamParamsSchema,
  createAssignmentBodySchema,
  type AssignmentListQuery,
  updateAssignmentBodySchema,
} from "../lib/assignment-validation.js";
import { MANAGERS, requireRole } from "../lib/team-access.js";
import { currentUser } from "../middleware/auth.js";
import { HttpError } from "../middleware/errors.js";

const today = sql`(now() at time zone (select time_zone from teams where id = assignments.team_id))::date`;
const statusCondition: Record<NonNullable<AssignmentListQuery["status"]>, SQL> = {
  completed: isNotNull(assignments.completedAt),
  open: and(isNull(assignments.completedAt), gte(assignments.deadline, today))!,
  overdue: and(isNull(assignments.completedAt), lt(assignments.deadline, today))!,
};

type Assignee = { id: string; name: string };

/**
 * The assignment's people as a JSON array, sorted by name; [] when unassigned.
 * Columns are qualified by hand: drizzle strips table names from column refs in single-table selects,
 * which would make the outer `assignments.id` resolve to `team_people.id` inside this subquery.
 */
const assigneesJson = sql<Assignee[]>`coalesce((
  select json_agg(json_build_object('id', p.id, 'name', p.name) order by lower(p.name))
  from ${assignmentPeople} ap
  inner join ${teamPeople} p on p.id = ap.person_id
  where ap.assignment_id = ${assignments}.id
), '[]'::json)`;

function selectAssignments() {
  return db
    .select({
      id: assignments.id,
      revision: assignments.revision,
      archivedAt: assignments.archivedAt,
      teamId: assignments.teamId,
      projectName: assignments.projectName,
      assignees: assigneesJson,
      createdBy: assignments.createdBy,
      assignDate: assignments.assignDate,
      deadline: assignments.deadline,
      priority: assignments.priority,
      tasks: assignments.tasks,
      notes: assignments.notes,
      completedAt: assignments.completedAt,
      createdAt: assignments.createdAt,
      updatedAt: assignments.updatedAt,
    })
    .from(assignments);
}

async function findAssignment(teamId: string, assignmentId: string) {
  const [row] = await selectAssignments()
    .where(and(eq(assignments.teamId, teamId), eq(assignments.id, assignmentId)))
    .limit(1);
  if (!row) {
    throw new HttpError(404, "Assignment not found");
  }
  return row;
}

async function assertAssignable(tx: Tx, teamId: string, personIds: string[]) {
  if (personIds.length === 0) {
    return;
  }
  const found = await tx
    .select({ id: teamPeople.id })
    .from(teamPeople)
    .where(and(eq(teamPeople.teamId, teamId), inArray(teamPeople.id, personIds))).for("key share");
  if (found.length !== personIds.length) {
    throw new HttpError(400, "Every assignee must be on this team’s people list");
  }
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function setAssignees(tx: Tx, assignmentId: string, personIds: string[]) {
  await tx.delete(assignmentPeople).where(eq(assignmentPeople.assignmentId, assignmentId));
  if (personIds.length > 0) {
    await tx.insert(assignmentPeople).values(personIds.map((personId) => ({ assignmentId, personId })));
  }
}

export const assignmentsRouter = Router({ mergeParams: true });

assignmentsRouter.get("/", async (req, res) => {
  const user = currentUser(req);
  const { teamId } = assignmentTeamParamsSchema.parse(req.params);
  await requireRole(teamId, user.id);
  const query = assignmentListQuerySchema.parse(req.query);

  const conditions: SQL[] = [eq(assignments.teamId, teamId),
    query.archived === "true" ? isNotNull(assignments.archivedAt) : isNull(assignments.archivedAt)];
  if (query.status) {
    conditions.push(statusCondition[query.status]);
  }
  if (query.personId) {
    conditions.push(
      inArray(
        assignments.id,
        db
          .select({ id: assignmentPeople.assignmentId })
          .from(assignmentPeople)
          .where(eq(assignmentPeople.personId, query.personId)),
      ),
    );
  }

  const rows = await selectAssignments()
    .where(and(...conditions))
    .orderBy(asc(assignments.deadline), asc(assignments.createdAt));

  res.json(rows);
});

assignmentsRouter.post("/", async (req, res) => {
  const user = currentUser(req);
  const { teamId } = assignmentTeamParamsSchema.parse(req.params);
  await requireRole(teamId, user.id, MANAGERS);
  const { personIds, completed, ...fields } = createAssignmentBodySchema.parse(req.body);

  const createdId = await db.transaction(async (tx) => {
    await assertAssignable(tx, teamId, personIds);
    const [created] = await tx
      .insert(assignments)
      .values({ ...fields, teamId, createdBy: user.id, completedAt: completed ? new Date() : null })
      .onConflictDoNothing({target:[assignments.teamId,assignments.sourceKey]})
      .returning({ id: assignments.id });
    if (!created) {
      const [prior] = await tx.select({id:assignments.id}).from(assignments)
        .where(and(eq(assignments.teamId, teamId), eq(assignments.sourceKey, fields.sourceKey!)));
      if (!prior) throw new HttpError(409, "Please retry the import");
      return prior.id;
    }
    await setAssignees(tx, created.id, personIds);
    await tx.insert(assignmentEvents).values({assignmentId:created.id, actorId:user.id,
      action: fields.sourceKey?.startsWith("legacy:") ? "Imported" : "Created", fields:[]});
    return created.id;
  });

  res.status(201).json(await findAssignment(teamId, createdId));
});

assignmentsRouter.get("/:assignmentId/events", async (req,res)=>{
  const {teamId,assignmentId}=assignmentParamsSchema.parse(req.params);
  await requireRole(teamId,currentUser(req).id);
  await findAssignment(teamId,assignmentId);
  const rows=await db.select({id:assignmentEvents.id, actor:authUsers.name, action:assignmentEvents.action,
    fields:assignmentEvents.fields, createdAt:assignmentEvents.createdAt}).from(assignmentEvents)
    .leftJoin(authUsers,eq(assignmentEvents.actorId,authUsers.id))
    .where(eq(assignmentEvents.assignmentId,assignmentId)).orderBy(desc(assignmentEvents.createdAt)).limit(100);
  res.json(rows);
});

function expectedRevision(header: string | undefined) {
  if(!header) throw new HttpError(428, "Refresh the board before making changes.");
  const match=/^"([1-9]\d*)"$/.exec(header);
  if(!match || Number(match[1])>2147483647) throw new HttpError(400, "Invalid assignment revision");
  return Number(match[1]);
}

function conflict() {
  return new HttpError(409, "This assignment changed. Review the latest version before saving.");
}

assignmentsRouter.patch("/:assignmentId", async (req, res) => {
  const user = currentUser(req);
  const { teamId, assignmentId } = assignmentParamsSchema.parse(req.params);
  // Assignees are plain names, not accounts, so only owners and managers can change assignments.
  await requireRole(teamId, user.id, MANAGERS);
  const body = updateAssignmentBodySchema.parse(req.body);
  const revision=expectedRevision(req.get("If-Match"));
  const existing = await findAssignment(teamId, assignmentId);
  if(existing.revision!==revision) throw conflict();

  const assignDate = body.assignDate ?? existing.assignDate;
  const deadline = body.deadline ?? existing.deadline;
  if (deadline < assignDate) {
    throw new HttpError(400, "Deadline cannot be earlier than assign date");
  }
  const { completed, personIds, archived, ...fields } = body;

  const changes = {
    ...fields,
    ...(completed === undefined
      ? {}
      : { completedAt: completed ? (existing.completedAt ?? new Date()) : null }),
    ...(archived === undefined ? {} : {archivedAt: archived ? new Date() : null}),
    revision: revision+1,
  };

  await db.transaction(async (tx) => {
    if (personIds) await assertAssignable(tx, teamId, personIds);
    const [updated]=await tx
        .update(assignments)
        .set(changes)
        .where(and(eq(assignments.teamId, teamId), eq(assignments.id, assignmentId),eq(assignments.revision,revision)))
        .returning({id:assignments.id});
    if(!updated)throw conflict();
    if (personIds !== undefined) {
      await setAssignees(tx, assignmentId, personIds);
    }
    const action=archived!==undefined ? archived?"Archived":"Restored" :
      completed!==undefined ? completed?"Completed":"Reopened" : "Edited";
    await tx.insert(assignmentEvents).values({assignmentId,actorId:user.id,action,
      fields:Object.keys(body).filter(key=>key!=="archived"&&key!=="completed")});
  });

  res.json(await findAssignment(teamId, assignmentId));
});

assignmentsRouter.delete("/:assignmentId", async (req, res) => {
  const user = currentUser(req);
  const { teamId, assignmentId } = assignmentParamsSchema.parse(req.params);
  await requireRole(teamId, user.id, MANAGERS);

  const revision=expectedRevision(req.get("If-Match"));
  const deleted = await db
    .delete(assignments)
    .where(and(eq(assignments.teamId, teamId), eq(assignments.id, assignmentId),
      eq(assignments.revision,revision),isNotNull(assignments.archivedAt)))
    .returning({ id: assignments.id });

  if (deleted.length === 0) {
    await findAssignment(teamId, assignmentId);
    throw new HttpError(409,"Refresh and archive the assignment before deleting it permanently.");
  }
  res.status(204).end();
});
