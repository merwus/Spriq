import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { VoiceConversationSession } from '../../services/voiceConversationSession';

/** An isolated ephemeral session per selected locale and initial level. */
export function useVoiceConversation(locale:string,initialLevel?:string){
  const session=useMemo(()=>new VoiceConversationSession(locale,initialLevel),[locale,initialLevel]);
  const state=useSyncExternalStore(session.subscribe,session.getSnapshot,session.getSnapshot);
  useEffect(()=>{session.activate();return()=>session.dispose();},[session]);
  return {...state,
    speakReplies:state.voiceEnabled,recordingAvailable:state.micAvailable,
    setDraft:session.setDraft,setScenario:session.setScenario,setLevel:session.setLevel,setProfile:session.setProfile,
    setRate:session.setRate,setAutoTurn:session.setAutoTurn,setVoiceEnabled:session.setVoiceEnabled,setSpeakReplies:session.setVoiceEnabled,
    refreshStatus:session.refreshStatus,start:session.start,warmup:session.warmup,startRecording:session.startRecording,
    stopRecording:session.stopRecording,cancelRecording:session.cancelRecording,sendText:session.sendText,
    interrupt:session.interrupt,replay:session.replay,clear:session.clear,dispose:session.dispose,
  };
}
