// This separate, loopback-only entry point never loads the hosted DB or its environment.
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import express from "express";
import { randomUUID } from "node:crypto";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import { resolve } from "node:path";
import { createSandbox } from "./database.js";
import { assignments, assignmentPeople, teamMembers, teamPeople, teams } from "../src/db/schema.js";
import { meRouter } from "../src/routes/me.js";
import { teamsRouter } from "../src/routes/teams.js";
import { createAuthMiddleware } from "../src/middleware/auth.js";
import { errorHandler,notFound } from "../src/middleware/errors.js";

const host="127.0.0.1",port=5174;
const origin="http://"+host+":"+port;
const {db,users}=await createSandbox();
const [team]=await db.insert(teams).values({name:"Design studio",timeZone:"UTC"}).returning();
const people=await db.insert(teamPeople).values(users.map(user=>({teamId:team.id,name:user.name}))).returning();
const roles=["owner","manager","member"] as const;
await db.insert(teamMembers).values(roles.map((role,i)=>({teamId:team.id,userId:users[i].id,role,personId:people[i].id})));
const date=(days:number)=>new Date(Date.now()+days*86400000).toISOString().slice(0,10);
const samples=[
  ["Mobile checkout","High",-2,1,"Frontend","Check the payment flow on small screens."],
  ["Update onboarding","High",0,2,"UI/UX","Prepare a walkthrough for new accounts."],
  ["Review release notes","Medium",0,0,"Content","Confirm changes with support."],
  ["Tablet accessibility","Medium",2,-1,"QA","Check keyboard access and zoom."],
  ["Insights API","Low",-1,1,"Backend","Verify the weekly export."],
  ["Navigation icons","Low",-1,3,"Design","Export icons for the next release."]
] as const;
for (const [index,[projectName,priority,days,person,tag,notes]] of samples.entries()){
  const [row]=await db.insert(assignments).values({projectName,priority,notes,teamId:team.id,createdBy:users[0].id,
    assignDate:date(-7),deadline:date(days),tasks:[tag],completedAt:index>=4?new Date():null}).returning();
  if(person>=0)await db.insert(assignmentPeople).values({assignmentId:row.id,personId:people[person].id});
}
const api=express();
const {privateKey,publicKey}=await generateKeyPair("ES256");
const key={...await exportJWK(publicKey),kid:"local",alg:"ES256"};
const user=users[0];
api.get("/preview/auth/.well-known/jwks.json",(_req,res)=>res.json({keys:[key]}));
api.get("/preview/auth/get-session",async(req,res)=>{
 if(req.headers.cookie?.includes("previewSignedOut=1"))return res.json(null);
 const token=await new SignJWT({name:user.name,email:user.email}).setProtectedHeader({alg:"ES256",kid:"local"}).setSubject(user.id)
   .setIssuer(origin).setAudience(origin).setExpirationTime("1h").sign(privateKey);
 const now=new Date();
 res.json({user:{...user,emailVerified:true,createdAt:now,updatedAt:now},session:{
   id:randomUUID(),userId:user.id,token,createdAt:now,updatedAt:now,expiresAt:new Date(Date.now()+3600000)}});
});
api.post("/preview/auth/sign-out",(_req,res)=>res.cookie("previewSignedOut","1",{path:"/preview",sameSite:"strict"}).json({success:true}));
api.get("/preview/start",(_req,res)=>res.clearCookie("previewSignedOut",{path:"/preview"}).redirect("/"));
api.use("/preview",notFound);
api.use("/api",createAuthMiddleware(origin+"/preview/auth"),express.json({limit:"100kb"}));
api.use("/api/me",meRouter);
api.use("/api/teams",teamsRouter);
api.use("/api",notFound);
api.use(errorHandler);
const server=await createServer({
  root:resolve(import.meta.dirname,"../../frontend"),configFile:false,envDir:false,mode:"preview",
  define:{"import.meta.env.VITE_NEON_AUTH_URL":JSON.stringify(origin+"/preview/auth"),"import.meta.env.VITE_API_URL":JSON.stringify("/api")},
  server:{host,port,strictPort:true,cors:false},
  plugins:[react(),{name:"isolated-preview", configureServer(vite){vite.middlewares.use(api)}}]
});
await server.listen();
console.log("Temporary local workspace at "+origin+". Sample data resets on restart.");
