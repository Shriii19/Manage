import {after,test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {createSandbox} from "../dev/database.js";
import {teamsRouter} from "../src/routes/teams.js";
import {errorHandler} from "../src/middleware/errors.js";
import type {Request,Response} from "express";

const {pg,users}=await createSandbox();
const [owner,manager,member,outside]=users;
after(()=>pg.close());

// Exercise the mounted Express router and real SQL without opening a port or contacting Neon.
async function call(user:typeof owner, method:string, url:string, body?:unknown, expected=200, revision?:number) {
 const [path,query]=url.split("?")
 const req={user,method,url,path,body,query:Object.fromEntries(new URLSearchParams(query)),headers:{},
  get:(name:string)=>name==="If-Match"&&revision?'"'+revision+'"':undefined} as unknown as Request
 let status=200
 const response=await new Promise<unknown>((resolve,reject)=>{
   const res={status(n:number){status=n;return this},json:resolve,end:()=>resolve(null)} as unknown as Response
   teamsRouter(req,res,(err:unknown)=>{
     if(!err){reject(new Error("Unmatched "+url));return}
     errorHandler(err,req,res,reject)
   })
 })
 assert.equal(status,expected,method+' '+url+' '+JSON.stringify(response))
 return response as any
}
async function setup(){
 const team=await call(owner,"POST","/",{name:"Test team",timeZone:"Asia/Calcutta"},201)
 const path="/"+team.id
 await call(owner,"POST",path+"/members",{email:manager.email,role:"manager"},201)
 await call(manager,"POST",path+"/members",{email:member.email},201)
 return {path,work:path+"/assignments"}
}
const form={projectName:"First assignment",tasks:["QA"],assignDate:"2026-12-10",deadline:"2026-12-12",notes:"Original"}

test("concurrent edits require a revision, preserve the latest notes and log changes",async()=>{
 const {work}=await setup()
 const original=await call(owner,"POST",work,form,201)
 const url=work+"/"+original.id
 await call(owner,"PATCH",url,{priority:"High"},428)
 await call(manager,"PATCH",url,{notes:"Manager update"},200,original.revision)
 await call(owner,"PATCH",url,{...form,priority:"High"},409,original.revision)
 const updated=await call(owner,"PATCH",url,{priority:"High"},200,2)
 assert.equal(updated.notes,"Manager update")
 assert.equal(updated.revision,3)
 const events=await call(member,"GET",url+"/events")
 assert.equal(events.length,3)
 assert.equal(events[1].actor,manager.name)
 assert.deepEqual(events[0].fields,["priority"])
 await call(member,"PATCH",url,{completed:true},403,3)
 await call(outside,"GET",url+"/events",undefined,404)
})
test("lost response and repeated import preserve completion and isolate teams",async()=>{
 const {work}=await setup()
 const row={...form,sourceKey:"legacy:same-key",completed:true}
 const created=await call(owner,"POST",work,row,201)
 const replay=await call(owner,"POST",work,row,201)
 assert.ok(created.completedAt)
 assert.equal(replay.id,created.id)
 assert.equal((await call(member,"GET",work+"?status=completed")).length,1)
 assert.equal((await call(member,"GET",work)).length,1)
 assert.equal((await call(owner,"GET",work+"/"+created.id+"/events")).length,1)
 const another=await setup()
 assert.notEqual((await call(owner,"POST",another.work,row,201)).id,created.id)
 await call(owner,"GET",work+"?assigneeId=me",undefined,400)
})
test("assignment removal, recovery, stale deletion and permanent deletion",async()=>{
 const {work}=await setup()
 const task=await call(owner,"POST",work,form,201)
 const url=work+"/"+task.id
 await call(manager,"DELETE",url,undefined,409,1)
 await call(owner,"PATCH",url,{archived:true},200,1)
 assert.equal((await call(owner,"GET",work)).length,0)
 assert.equal((await call(owner,"GET",work+"?archived=true")).length,1)
 await call(manager,"PATCH",url,{archived:false},200,2)
 await call(owner,"PATCH",url,{archived:true},200,3)
 await call(owner,"DELETE",url,undefined,409,2)
 await call(owner,"DELETE",url,undefined,204,4)
 await call(owner,"GET",url+"/events",undefined,404)
})
test("linking is owner-only and removing a person leaves the account intact",async()=>{
 const {path,work}=await setup()
 const person=await call(manager,"POST",path+"/people",{name:"Tester"},201)
 const other=await setup()
 const link=path+"/members/"+member.id+"/person"
 await call(manager,"PATCH",link,{personId:person.id},403)
 await call(owner,"PATCH",other.path+"/members/"+member.id+"/person",{personId:person.id},400)
 await call(owner,"PATCH",link,{personId:person.id},204)
 await call(owner,"PATCH",path+"/members/"+manager.id+"/person",{personId:person.id},409)
 await call(owner,"POST",work,{...form,personIds:[person.id]},201)
 await call(manager,"DELETE",path+"/people/"+person.id,undefined,204)
 const [task]=await call(member,"GET",work)
 assert.deepEqual(task.assignees,[])
 assert.equal(task.revision,2)
 assert.equal((await call(member,"GET",path+"/members")).find((u:typeof member)=>u.email===member.email).personId,null)
})
test("ownership transfer is atomic and only current team members can own teams",async()=>{
 const {path}=await setup()
 await call(manager,"POST",path+"/transfer",{userId:member.id},403)
 await call(owner,"POST",path+"/transfer",{userId:randomUUID()},404)
 await call(owner,"POST",path+"/transfer",{userId:manager.id},204)
 await call(owner,"DELETE",path,undefined,403)
 await call(manager,"DELETE",path+"/members/"+manager.id,undefined,400)
 await call(manager,"DELETE",path,undefined,204)
})
test("invites are revocable, limited to the intended email, and single-use",async()=>{
 const {path}=await setup()
 const invites=path+"/invitations"
 const email=outside.email
 await call(member,"POST",invites,{email},403)
 const revoked=await call(owner,"POST",invites,{email},201)
 await call(owner,"DELETE",invites+"/"+revoked.id,undefined,204)
 await call(outside,"POST","/invitations/"+revoked.id+"/accept",undefined,404)
 const invite=await call(manager,"POST",invites,{email},201)
 const accept="/invitations/"+invite.id+"/accept"
 await call(member,"POST",accept,undefined,404)
 await call(outside,"POST",accept)
 await call(outside,"POST",accept,undefined,404)
 await call(outside,"POST",path+"/assignments",form,403)
})

test("account removal cannot strand an ownerless team",async()=>{
 const {path}=await setup()
 await assert.rejects(pg.query('delete from neon_auth."user" where id=$1',[owner.id]),/Transfer ownership/)
 await call(owner,"DELETE",path,undefined,204)
})
test("browser time zone aliases work and an invalid zone is rejected",async()=>{
 const team=await call(owner,"POST","/",{name:"Local time",timeZone:"Asia/Kolkata"},201)
 const assignments="/"+team.id+"/assignments"
 const {rows}=await pg.query<{today:string}>("select (now() at time zone 'Asia/Kolkata')::date::text as today")
 await call(owner,"POST",assignments,{...form,assignDate:rows[0].today, deadline:rows[0].today},201)
 assert.equal((await call(owner,"GET",assignments+"?status=open")).length,1)
 assert.equal((await call(owner,"GET",assignments+"?status=overdue")).length,0)
 await call(owner,"POST","/",{name:"Invalid",timeZone:"Imaginary/Place"},400)
})
