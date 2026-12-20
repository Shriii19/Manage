import { and, asc, eq, gt, sql } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { authUsers } from "../db/auth-schema.js";
import { db } from "../db/client.js";
import { assignments, invitations, teamMembers, teamPeople, teams } from "../db/schema.js";
import { getRole, listTeamsForUser, MANAGERS, requireRole } from "../lib/team-access.js";
import { currentUser } from "../middleware/auth.js";
import { HttpError } from "../middleware/errors.js";
import { assignmentsRouter } from "./assignments.js";
import { peopleRouter } from "./people.js";

const teamParams = z.object({ teamId: z.uuid() });
const memberParams = teamParams.extend({ userId: z.uuid() });

const teamBody = z.object({ name: z.string().trim().min(1).max(120) });
const zone=z.string().max(80).refine(value=>{
  // Browsers may use a newer IANA alias than the server's ICU data.
  if(value!=="UTC"&&!value.includes("/"))return false;
  try{new Intl.DateTimeFormat("en",{timeZone:value});return true;}catch{return false;}
},"Choose a valid team time zone");
const teamSettings=teamBody.extend({timeZone:zone.optional()});
const assignableRole = z.enum(["manager", "member"]);
const addMemberBody = z.object({
  email: z.email().transform((email) => email.toLowerCase()),
  role: assignableRole.default("member"),
});
const updateMemberBody = z.object({ role: assignableRole });

export const teamsRouter = Router();

teamsRouter.get("/", async (req, res) => {
  res.json(await listTeamsForUser(currentUser(req).id));
});

teamsRouter.post("/", async (req, res) => {
  const user = currentUser(req);
  const { name,timeZone } = teamSettings.parse(req.body);

  const team = await db.transaction(async (tx) => {
    const [created] = await tx.insert(teams).values({ name,timeZone }).returning();
    await tx.insert(teamMembers).values({ teamId: created.id, userId: user.id, role: "owner" });
    return created;
  });

  res.status(201).json({ ...team, role: "owner" });
});

teamsRouter.patch("/:teamId", async (req, res) => {
  const user = currentUser(req);
  const { teamId } = teamParams.parse(req.params);
  const role = await requireRole(teamId, user.id, ["owner"]);
  const settings = teamSettings.parse(req.body);

  const [team] = await db.update(teams).set(settings).where(eq(teams.id, teamId)).returning();
  res.json({ ...team, role });
});

teamsRouter.delete("/:teamId", async (req, res) => {
  const user = currentUser(req);
  const { teamId } = teamParams.parse(req.params);
  await requireRole(teamId, user.id, ["owner"]);

  await db.delete(teams).where(eq(teams.id, teamId));
  res.status(204).end();
});

teamsRouter.get("/:teamId/members", async (req, res) => {
  const user = currentUser(req);
  const { teamId } = teamParams.parse(req.params);
  await requireRole(teamId, user.id);

  const members = await db
    .select({
      userId: teamMembers.userId,
      personId: teamMembers.personId,
      name: authUsers.name,
      email: authUsers.email,
      image: authUsers.image,
      role: teamMembers.role,
      joinedAt: teamMembers.createdAt,
    })
    .from(teamMembers)
    .innerJoin(authUsers, eq(authUsers.id, teamMembers.userId))
    .where(eq(teamMembers.teamId, teamId))
    .orderBy(asc(authUsers.name));

  res.json(members);
});

teamsRouter.post("/:teamId/members", async (req, res) => {
  const user = currentUser(req);
  const { teamId } = teamParams.parse(req.params);
  const actorRole = await requireRole(teamId, user.id, MANAGERS);
  const body = addMemberBody.parse(req.body);

  if (actorRole === "manager" && body.role !== "member") {
    throw new HttpError(403, "Managers can only add members");
  }

  const [target] = await db
    .select({ id: authUsers.id, name: authUsers.name, email: authUsers.email, image: authUsers.image })
    .from(authUsers)
    .where(sql`lower(${authUsers.email}) = ${body.email}`)
    .limit(1);

  if (!target) {
    throw new HttpError(404, "No account found with that email. Ask them to sign up first.");
  }

  const [membership] = await db.transaction(async tx=>{
    const created=await tx.insert(teamMembers)
    .values({ teamId, userId: target.id, role: body.role })
    .onConflictDoNothing()
    .returning();
    if(created.length)await tx.delete(invitations).where(and(eq(invitations.teamId,teamId),eq(invitations.email,body.email)));
    return created;
  });

  if (!membership) {
    throw new HttpError(409, "That user is already a member of this team");
  }

  res.status(201).json({
    userId: target.id,
    name: target.name,
    email: target.email,
    image: target.image,
    role: membership.role,
    joinedAt: membership.createdAt,
  });
});

teamsRouter.patch("/:teamId/members/:userId", async (req, res) => {
  const user = currentUser(req);
  const { teamId, userId } = memberParams.parse(req.params);
  await requireRole(teamId, user.id, ["owner"]);
  const { role } = updateMemberBody.parse(req.body);

  const targetRole = await getRole(teamId, userId);
  if (!targetRole) {
    throw new HttpError(404, "Member not found");
  }
  if (targetRole === "owner") {
    throw new HttpError(400, "The owner's role can't be changed");
  }

  const [updated] = await db
    .update(teamMembers)
    .set({ role })
    .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, userId), eq(teamMembers.role,targetRole))).returning();
  if(!updated) throw new HttpError(409,"Access has changed. Refresh the team.");

  res.json({ userId, role });
});

teamsRouter.delete("/:teamId/members/:userId", async (req, res) => {
  const user = currentUser(req);
  const { teamId, userId } = memberParams.parse(req.params);
  const actorRole = await requireRole(teamId, user.id);

  const targetRole = await getRole(teamId, userId);
  if (!targetRole) {
    throw new HttpError(404, "Member not found");
  }
  if (targetRole === "owner") {
    throw new HttpError(400, "Transfer ownership before removing the owner.");
  }

  const canRemove =
    userId === user.id ||
    actorRole === "owner" ||
    (actorRole === "manager" && targetRole === "member");
  if (!canRemove) {
    throw new HttpError(403, "You don't have permission to remove this member");
  }

  await db.transaction(async (tx) => {
    const [removed]=await tx
      .delete(teamMembers)
      .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, userId),eq(teamMembers.role,targetRole))).returning();
    if(!removed) throw new HttpError(409,"Access has changed. Refresh the team.");
    // A revoked account must not be able to reuse a pending invitation.
    const [account]=await tx.select({email:authUsers.email}).from(authUsers).where(eq(authUsers.id,userId));
    if(account)await tx.delete(invitations).where(and(eq(invitations.teamId,teamId),eq(invitations.email,account.email.toLowerCase())));
    await tx
      .update(assignments)
      .set({ assigneeId: null })
      .where(and(eq(assignments.teamId, teamId), eq(assignments.assigneeId, userId)));
  });

  res.status(204).end();
});

teamsRouter.post("/:teamId/transfer",async (req,res)=>{
  const {teamId}=teamParams.parse(req.params);
  const {userId}=z.object({userId:z.uuid()}).parse(req.body);
  const actor=currentUser(req).id;
  await requireRole(teamId,actor,["owner"]);
  if(actor===userId)throw new HttpError(400,"Choose another account");
  await db.transaction(async tx=>{
    const [previous]=await tx.update(teamMembers).set({role:"manager"})
      .where(and(eq(teamMembers.teamId,teamId),eq(teamMembers.userId,actor),eq(teamMembers.role,"owner"))).returning();
    if(!previous)throw new HttpError(409,"Ownership changed. Refresh your team.");
    const [next]=await tx.update(teamMembers).set({role:"owner"})
      .where(and(eq(teamMembers.teamId,teamId),eq(teamMembers.userId,userId))).returning();
    if(!next)throw new HttpError(404,"Choose a current member");
  });
  res.status(204).end();
});

teamsRouter.patch("/:teamId/members/:userId/person",async(req,res)=>{
  const {teamId,userId}=memberParams.parse(req.params);
  await requireRole(teamId,currentUser(req).id,["owner"]);
  const {personId}=z.object({personId:z.uuid().nullable()}).parse(req.body);
  await db.transaction(async tx=>{
    if(personId){
      const [person]=await tx.select().from(teamPeople).where(and(eq(teamPeople.id,personId),eq(teamPeople.teamId,teamId))).for("update");
      if(!person)throw new HttpError(400,"Choose an assignee from this team");
      const [linked]=await tx.select().from(teamMembers).where(eq(teamMembers.personId,personId));
      if(linked && linked.userId!==userId)throw new HttpError(409,"Already linked to another account");
    }
    const [updated]=await tx.update(teamMembers).set({personId})
      .where(and(eq(teamMembers.teamId,teamId),eq(teamMembers.userId,userId))).returning();
    if(!updated)throw new HttpError(404,"Member not found");
  });
  res.status(204).end();
});

teamsRouter.get("/:teamId/invitations",async(req,res)=>{
  const {teamId}=teamParams.parse(req.params);
  await requireRole(teamId,currentUser(req).id,MANAGERS);
  res.json(await db.select().from(invitations).where(and(eq(invitations.teamId,teamId),gt(invitations.expiresAt,new Date()))));
});

teamsRouter.post("/:teamId/invitations",async(req,res)=>{
  const {teamId}=teamParams.parse(req.params);
  await requireRole(teamId,currentUser(req).id,MANAGERS);
  const email=z.email().parse(req.body?.email).toLowerCase();
  const [member]=await db.select({id:teamMembers.userId}).from(teamMembers)
    .innerJoin(authUsers,eq(teamMembers.userId,authUsers.id))
    .where(and(eq(teamMembers.teamId,teamId),sql`lower(${authUsers.email}) = ${email}`));
  if(member)throw new HttpError(409,"This account already has access");
  const expiresAt=new Date(Date.now()+7*86400000);
  const [invite]=await db.insert(invitations).values({teamId,email,expiresAt}).onConflictDoUpdate({
    target:[invitations.teamId,invitations.email], set:{id:sql`gen_random_uuid()`,expiresAt}
  }).returning();
  res.status(201).json(invite);
});

teamsRouter.delete("/:teamId/invitations/:id",async(req,res)=>{
  const {teamId,id}=teamParams.extend({id:z.uuid()}).parse(req.params);
  await requireRole(teamId,currentUser(req).id,MANAGERS);
  await db.delete(invitations).where(and(eq(invitations.teamId,teamId),eq(invitations.id,id)));
  res.status(204).end();
});

teamsRouter.post("/invitations/:id/accept",async(req,res)=>{
  const id=z.uuid().parse(req.params.id);
  const user=currentUser(req);
  const teamId=await db.transaction(async tx=>{
    const [account]=await tx.select({email:authUsers.email}).from(authUsers).where(eq(authUsers.id,user.id));
    if(!account)throw new HttpError(401,"Sign in again");
    const [invite]=await tx.delete(invitations).where(and(eq(invitations.id,id),
      eq(invitations.email,account.email.toLowerCase()),gt(invitations.expiresAt,new Date()))).returning();
    if(!invite)throw new HttpError(404,"This invitation expired, was revoked or belongs to another email.");
    await tx.insert(teamMembers).values({teamId:invite.teamId,userId:user.id,role:"member"}).onConflictDoNothing();
    return invite.teamId;
  });
  res.json({teamId});
});

teamsRouter.use("/:teamId/assignments", assignmentsRouter);
teamsRouter.use("/:teamId/people", peopleRouter);
