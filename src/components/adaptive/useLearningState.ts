import {useEffect,useState} from 'react';
import {readLearning} from '../../services/adaptiveExam';
export function useLearningState(scope:string){
 const [state,setState]=useState(()=>readLearning(scope));
 useEffect(()=>{
 const refresh=()=>setState(readLearning(scope));
 const remote=(e:Event)=>{if((e as CustomEvent).detail?.scope===scope)refresh();};
 const storage=(e:StorageEvent)=>{if(!e.key||e.key.startsWith('spriq_private_v1:'))refresh();};
 refresh();window.addEventListener('spriq:private-study-edited',refresh);window.addEventListener('spriq:private-study-remote',remote);window.addEventListener('storage',storage);
 return()=>{window.removeEventListener('spriq:private-study-edited',refresh);window.removeEventListener('spriq:private-study-remote',remote);window.removeEventListener('storage',storage);};},[scope]);
 return state;
}
