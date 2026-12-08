import type { CompleteNewPasswordInput, Notification, Principal, SignInInput } from "@pacd/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { AppShell } from "./components/app-shell";
import { authMode, hostedAuthClient } from "./features/auth/auth-client";
import { HostedLoginPage, LoginPage } from "./features/auth/login-page";
import { ApiError, apiClient } from "./lib/api-client";
import { addBasePath, normalizeBasePath, stripBasePath } from "./lib/base-path";
import { getNavigationPath, resolveRoute } from "./lib/navigation";
import { AccountsPage, AuditPage, OverviewPage, ProfilePage, SubmissionsPage, WorkPage } from "./pages/functional-pages";
const deploymentBasePath = normalizeBasePath(import.meta.env.BASE_URL);
const currentPath = () => stripBasePath(window.location.pathname, deploymentBasePath) ?? window.location.pathname;

export function App() {
  const [pathname,setPathname]=useState(currentPath);
  const [loginError,setLoginError]=useState<string|null>(null);
  const [authPending,setAuthPending]=useState(false);
  const [needsNewPassword,setNeedsNewPassword]=useState(false);
  const [focusTarget,setFocusTarget]=useState<{entityId:string;entityType:Notification["entityType"];token:number}|null>(null);
  const queryClient=useQueryClient();
  const principalQuery=useQuery({queryKey:["principal"],queryFn:apiClient.me,retry:false,refetchInterval:false});
  const priorPrincipal=useRef<string|null>(null);
  useEffect(()=>{
    const current=principalQuery.data?`${principalQuery.data.id}:${principalQuery.data.policyVersion}`:null;
    if(priorPrincipal.current&&current&&priorPrincipal.current!==current){
      queryClient.removeQueries({predicate:query=>query.queryKey[0]!=="principal"});
    }
    priorPrincipal.current=current;
  },[principalQuery.data,queryClient]);
  const signedOut=principalQuery.error instanceof ApiError&&principalQuery.error.status===401;
  const identities=useQuery({queryKey:["local-identities"],queryFn:apiClient.listIdentities,enabled:authMode==="local"&&signedOut,retry:false});

  useEffect(() => {
    const updatePath = () => setPathname(currentPath());
    window.addEventListener("popstate", updatePath);
    return () => window.removeEventListener("popstate", updatePath);
  }, []);

  function navigate(path: string, replace = false) {
    const browserPath = addBasePath(path, deploymentBasePath);
    if (window.location.pathname === browserPath) return;
    window.history[replace ? "replaceState" : "pushState"]({}, "", browserPath);
    setPathname(path);
  }

  const routeResolution=principalQuery.data?resolveRoute(pathname,principalQuery.data):null;
  useEffect(() => {
    if(routeResolution?.kind!=="redirect")return;
    window.history.replaceState({},"",addBasePath(routeResolution.path, deploymentBasePath));
    setPathname(routeResolution.path);
  },[routeResolution]);

  async function signIn(id:string){setLoginError(null);try{await apiClient.signInLocal(id);await queryClient.invalidateQueries({queryKey:["principal"]});}catch(error){setLoginError(error instanceof Error?error.message:"Unable to sign in");}}
  async function signInHosted(input:SignInInput){setLoginError(null);setAuthPending(true);try{const outcome=await hostedAuthClient.signIn(input);if(outcome.status==="NEW_PASSWORD_REQUIRED"){setNeedsNewPassword(true);return;}await queryClient.invalidateQueries({queryKey:["principal"]});}catch(error){setLoginError(error instanceof Error?error.message:"Unable to sign in");}finally{setAuthPending(false);}}
  async function completeNewPassword(input:CompleteNewPasswordInput){setLoginError(null);setAuthPending(true);try{await hostedAuthClient.completeNewPassword(input);setNeedsNewPassword(false);await queryClient.invalidateQueries({queryKey:["principal"]});}catch(error){setLoginError(error instanceof Error?error.message:"Unable to update password");}finally{setAuthPending(false);}}
  function signOut(){void hostedAuthClient.signOut().finally(()=>{apiClient.clearIdentity();queryClient.clear();navigate("/login",true);void queryClient.invalidateQueries({queryKey:["principal"]});});}

  if(principalQuery.isPending)return <div className="grid min-h-screen place-items-center type-body text-[var(--muted)]">Connecting to PACD Dashboard...</div>;
  const connectionError=!signedOut&&principalQuery.error instanceof Error?principalQuery.error.message:null;
  if(!principalQuery.data){
    if(authMode==="cognito")return <HostedLoginPage error={loginError??connectionError} isPending={authPending} needsNewPassword={needsNewPassword} onCompleteNewPassword={input=>void completeNewPassword(input)} onSignIn={input=>void signInHosted(input)}/>;
    return <LoginPage error={loginError??connectionError??(identities.error instanceof Error?identities.error.message:null)} identities={identities.data??[]} isLoading={signedOut&&identities.isPending} onRetry={()=>{setLoginError(null);void principalQuery.refetch();}} onSignIn={id=>void signIn(id)}/>;
  }
  const principal=principalQuery.data;
  const resolution=routeResolution??{kind:"not-found" as const};
  if(resolution.kind==="redirect") return null;
  const activePage=resolution.kind==="allowed"?resolution.pageId:"";
  function navigateToPage(pageId:string){const path=getNavigationPath(pageId,principal);if(path)navigate(path);}
  function openNotification(item:Notification){setFocusTarget({entityId:item.entityId,entityType:item.entityType,token:Date.now()});navigate(item.entityType==="WORK"?"/work":"/submissions");}
  return <AppShell activePage={activePage} onNavigate={navigateToPage} onOpenNotification={openNotification} onSignOut={signOut} principal={principal}>
    {resolution.kind==="allowed"?<Route activePage={resolution.pageId} focusTarget={focusTarget} onFocusHandled={()=>setFocusTarget(null)} onNavigate={navigateToPage} principal={principal}/>:resolution.kind==="forbidden"?<RouteMessage code="403" description="You do not have permission to open this area." title="Access denied"/>:<RouteMessage code="404" description="The page does not exist or may have moved." title="Page not found"/>}
  </AppShell>;
}

function RouteMessage({code,description,title}:{code:string;description:string;title:string}){
  return <section className="mx-auto max-w-2xl rounded-xl border border-[var(--border)] bg-white p-8 text-center"><p className="type-overline text-[var(--navy-500)]">{code}</p><h1 className="type-page-title mt-2 text-[var(--navy-900)]">{title}</h1><p className="type-body mt-3 text-[var(--muted)]">{description}</p><a className="mt-6 inline-flex min-h-10 items-center rounded-lg bg-[var(--navy-700)] px-4 type-label text-white hover:bg-[var(--navy-800)]" href={addBasePath("/dashboard", deploymentBasePath)}>Return to dashboard</a></section>;
}

function Route({activePage,focusTarget,onFocusHandled,onNavigate,principal}:{activePage:string;focusTarget:{entityId:string;entityType:Notification["entityType"];token:number}|null;onFocusHandled:()=>void;onNavigate:(page:string)=>void;principal:Principal}){
  switch(activePage){
    case "overview": return <OverviewPage onNavigate={onNavigate}/>;
    case "work": return <WorkPage focusId={focusTarget?.entityType==="WORK"?focusTarget.entityId:null} onFocusHandled={onFocusHandled} principal={principal}/>;
    case "submissions": return <SubmissionsPage focusId={focusTarget?.entityType==="SUBMISSION"?focusTarget.entityId:null} onFocusHandled={onFocusHandled} principal={principal}/>;
    case "accounts": return <AccountsPage principal={principal}/>;
    case "audit": return <AuditPage/>;
    case "profile": return <ProfilePage principal={principal}/>;
    default:return <OverviewPage onNavigate={onNavigate}/>;
  }
}
