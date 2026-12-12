// Rehearsal only. No import in browser code, no endpoint or live I/O.
const modes=new Set(['normal','hard','oni_hard']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function identity(run){
  if(!uuid.test(run?.p_run_id??'')||!uuid.test(run?.p_player_key??'')||
     !modes.has(run?.p_mode)||!(run?.p_display_name===null||typeof run?.p_display_name==='string'))return null;
  // Reproduce PostgreSQL btrim(text)'s default ASCII-space handling.
  const name=(run.p_display_name??'').replace(/^ +| +$/g,'')||null;
  if(name!==null&&(Array.from(name).length>24||/[\u0000-\u001f\u007f-\u009f]/u.test(name)))return null;
  return {p_run_id:run.p_run_id.toLowerCase(),p_player_key:run.p_player_key.toLowerCase(),
    p_mode:run.p_mode,p_display_name:name};
}
const same=(saved,run)=>saved && Object.hasOwn(saved,'accepted') && saved.accepted===true &&
  Object.entries(run).every(([key,value])=>Object.hasOwn(saved,key)&&saved[key]===value);

export async function deliverJungleLegacy(ports,value, score){
  const run=identity(value);
  if(!run||(score!==undefined&&(!run.p_display_name||!Number.isInteger(score)||score<1||score>1000)))return false;
  return ports.lock(run.p_run_id,async()=>{
    let known=false;
    try{known=same(await ports.read(run.p_run_id),run);}catch{/* Unknown is not proof. */}
    const ready=async()=>{
      if(await ports.start({...run})!==true)return false;
      try{await ports.write(run.p_run_id,{...run,accepted:true});}catch{/* Only this call knows. */}
      return true;
    };
    if(score===undefined)return known||await ready();
    if(!known && !(await ready()))return false;
    const done=await ports.finish({...run},score);
    if(done===true)return true;
    // Boolean false can mean several things. One same-ID recheck only when
    // we skipped the normal start RPC; never infer a missing row or overwrite a score.
    return done===false&&known&&(await ready())&&(await ports.finish({...run},score))===true;
  });
}
