export const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

export const toggleReactionInList = (list, msgId, emoji, actor) =>
  list.map((m) => {
    if (m.id !== msgId) return m;
    const prevReacts = m.reactions || {};
    const users = prevReacts[emoji] || [];
    const nextUsers = users.includes(actor) ? users.filter((u) => u !== actor) : [...users, actor];
    const nextReacts = { ...prevReacts, [emoji]: nextUsers };
    if (nextUsers.length === 0) delete nextReacts[emoji];
    return { ...m, reactions: nextReacts };
  });

export const mapChatHistoryItem = (m, myName) => ({
  ...m,
  isMe: Boolean(myName && m.authorName === myName),
  reactions: m.reactions || {},
});

export async function acquireCameraVideoTrack() {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null;
  const hdConstraints = {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    aspectRatio: { ideal: 16 / 9 },
    frameRate: { ideal: 30, max: 30 },
  };
  try {
    const stream = await navigator.mediaDevices
      .getUserMedia({ video: hdConstraints, audio: false })
      .catch(() => navigator.mediaDevices.getUserMedia({ video: true, audio: false }));
    return stream.getVideoTracks()[0] || null;
  } catch {
    return null;
  }
}

export async function acquireCameraStream(currentStream) {
  const liveTracks = (currentStream?.getVideoTracks?.() || []).filter((t) => t.readyState === 'live');
  if (liveTracks.length > 0) {
    liveTracks.forEach((t) => { t.enabled = true; });
    return currentStream;
  }
  const newTrack = await acquireCameraVideoTrack();
  if (!newTrack) return null;
  const audioTracks = (currentStream?.getAudioTracks?.() || []).filter((t) => t.readyState === 'live');
  return typeof MediaStream !== 'undefined' ? new MediaStream([...audioTracks, newTrack]) : currentStream;
}
