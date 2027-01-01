/** Bound work even when its implementation (CacheStorage, module loading,
 * crypto, etc.) cannot itself receive an AbortSignal. Late results cannot
 * resolve a new runtime attempt. Always consume a late rejection. */
export function abortable<T>(work:Promise<T>,signal?:AbortSignal):Promise<T>{
  if(!signal)return work;
  return new Promise((resolve,reject)=>{
    const cleanup=()=>signal.removeEventListener('abort',stop);
    const stop=()=>{cleanup();reject(signal.reason??new Error('Запуск отменён.'));};
    work.then(value=>{cleanup();resolve(value);},error=>{cleanup();reject(error);});
    signal.addEventListener('abort',stop,{once:true});
    if(signal.aborted)stop();
  });
}
