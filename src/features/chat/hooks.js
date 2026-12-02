/*
 * React hooks for the chat feature (kept apart from components so React's
 * fast refresh works).
 */
import { createContext, useContext, useEffect, useState } from "react";

export const ChatContext = createContext(null);

/** Chat state from ChatProvider, or null when chat isn't available (admin, logged out). */
export const useChat = () => useContext(ChatContext);

/** Live online status for a user, from the Realtime Database. */
export function usePresence(uid) {
  const chat = useChat();
  const watchStatus = chat?.core?.watchStatus;
  const [status, setStatus] = useState(null);
  useEffect(() => {
    if (!watchStatus || !uid) return undefined;
    return watchStatus(uid, setStatus);
  }, [watchStatus, uid]);
  return status;
}
