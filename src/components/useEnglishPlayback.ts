import { useSyncExternalStore } from 'react';
import { getSpeechPlaybackState, subscribeSpeechPlayback } from '../services/speechPlayback';

export function useEnglishPlayback() {
  const snapshot=useSyncExternalStore(subscribeSpeechPlayback,getSpeechPlaybackState,getSpeechPlaybackState);
  const english=snapshot.requestedLocale?.toLowerCase().startsWith('en');
  return {
    ...snapshot,
    isEnglish:Boolean(english),
    busy:Boolean(english&&(snapshot.phase==='loading'||snapshot.phase==='playing')),
  };
}
