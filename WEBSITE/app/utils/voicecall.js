/**
 * Silent Key — Full-Screen 1-to-1 & Group Encrypted WebRTC Voice Call Engine (v14.11.20)
 * Features:
 * 1. Supports both 1-to-1 Private Voice Calls AND Group Voice Calls (strictly capped at MAX_GROUP_CALL_PARTICIPANTS = 8).
 * 2. Full-Screen Call Overlay when calling or connected.
 * 3. Receiver gets repetitive ringtone + notification and a Full-Screen Incoming Call screen with:
 *    - [🔇 Mute Ring] (silences repetitive ringing AND exits full-screen to a quiet top bar)
 *    - [🟢 Answer]    (joins call if < 8 participants and opens Full-Screen active call)
 *    - [🔴 Hang Up]   (declines/dismisses call)
 * 4. Video Calls remain marked "Coming Soon" for a future update.
 */
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, useRef, useCallback } from "react";
import { doc, getDoc, onSnapshot, setDoc, updateDoc, serverTimestamp, arrayUnion, arrayRemove } from "firebase/firestore";
import { db } from "../firebase.js?v=14.11.20";
import { toMillis } from "./time.js?v=14.11.20";
import { showMessageNotification } from "./notifications.js?v=14.11.20";

export const MAX_GROUP_CALL_PARTICIPANTS = 8;
export const CALL_LOG_PREFIX = "📞CALL1:";

export function formatCallDurationText(totalSeconds = 0) {
  const secs = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hrs = Math.floor(secs / 3600);
  const mins = Math.floor((secs % 3600) / 60);
  const remSecs = secs % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, "0")}m ${String(remSecs).padStart(2, "0")}s`;
  }
  return `${String(mins).padStart(2, "0")}m ${String(remSecs).padStart(2, "0")}s`;
}

export function formatCallTimestampText(ms) {
  if (!ms || Number.isNaN(Number(ms))) return "Unknown time";
  try {
    return new Date(Number(ms)).toLocaleString([], {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
  } catch {
    return new Date(Number(ms)).toISOString();
  }
}

/**
 * Formats a structured call log chat message (📞CALL1:<json>) containing:
 * - Who started the call (callerName, callerId)
 * - How much time the call lasted (durationSeconds, durationFormatted)
 * - When the call arrived/started (arrivedAtMs, arrivedAtFormatted)
 * - When the call ended (endedAtMs, endedAtFormatted)
 */
export function formatCallLogMessage({
  callType = "private",
  callMedium = "voice",
  callerId = "",
  callerName = "Silent Key User",
  status = "completed",
  durationSeconds = 0,
  arrivedAtMs = Date.now(),
  endedAtMs = Date.now(),
  participantsCount = 1
} = {}) {
  const cleanDuration = Math.max(0, Math.floor(Number(durationSeconds) || 0));
  const payload = {
    callType: callType === "group" ? "group" : "private",
    callMedium: callMedium === "video" ? "video" : "voice",
    callerId: String(callerId || ""),
    callerName: String(callerName || "Silent Key User"),
    status: ["completed", "missed", "declined"].includes(status) ? status : "completed",
    durationSeconds: cleanDuration,
    durationFormatted: formatCallDurationText(cleanDuration),
    arrivedAtMs: Number(arrivedAtMs) || Date.now(),
    arrivedAtFormatted: formatCallTimestampText(arrivedAtMs || Date.now()),
    endedAtMs: Number(endedAtMs) || Date.now(),
    endedAtFormatted: formatCallTimestampText(endedAtMs || Date.now()),
    participantsCount: Math.max(1, Math.min(MAX_GROUP_CALL_PARTICIPANTS, Number(participantsCount) || 1))
  };
  return `${CALL_LOG_PREFIX}${JSON.stringify(payload)}`;
}

export function parseCallLogMessage(rawText) {
  if (!rawText || typeof rawText !== "string" || !rawText.startsWith(CALL_LOG_PREFIX)) {
    return null;
  }
  try {
    const data = JSON.parse(rawText.slice(CALL_LOG_PREFIX.length));
    if (!data || typeof data !== "object") return null;
    return {
      callType: data.callType === "group" ? "group" : "private",
      callMedium: data.callMedium === "video" ? "video" : "voice",
      callerId: String(data.callerId || ""),
      callerName: String(data.callerName || "Silent Key User"),
      status: data.status || "completed",
      durationSeconds: Number(data.durationSeconds || 0),
      durationFormatted: data.durationFormatted || formatCallDurationText(data.durationSeconds || 0),
      arrivedAtMs: Number(data.arrivedAtMs || 0),
      arrivedAtFormatted: data.arrivedAtFormatted || formatCallTimestampText(data.arrivedAtMs),
      endedAtMs: Number(data.endedAtMs || 0),
      endedAtFormatted: data.endedAtFormatted || formatCallTimestampText(data.endedAtMs),
      participantsCount: Number(data.participantsCount || 1)
    };
  } catch {
    return null;
  }
}

const RTC_ICE_SERVERS = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" }
  ]
};

function playSynthesizedRingTone(isIncoming = true) {
  try {
    const AudioCtxClass = window.__skGlobalAudioCtx || window.AudioContext || window.webkitAudioContext;
    if (!AudioCtxClass) return;
    const ctx = window.__skGlobalAudioCtx || (typeof AudioCtxClass === 'function' ? new AudioCtxClass() : null);
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = "sine";
    osc2.type = "sine";

    if (isIncoming) {
      osc1.frequency.setValueAtTime(523.25, now);
      osc2.frequency.setValueAtTime(659.25, now);
    } else {
      osc1.frequency.setValueAtTime(440, now);
      osc2.frequency.setValueAtTime(480, now);
    }

    // Loud, crisp 0.60 gain (almost 10x louder than old 0.07 volume)
    gain.gain.setValueAtTime(0.60, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 1.25);
    osc2.stop(now + 1.25);
  } catch {}
}

export function useVoiceCall({ conversationId, myUid, myName, otherUid, otherName, isGroup, onToast, onLogCallMessage }) {
  const [callState, setCallState] = useState("idle"); // "idle" | "calling" | "incoming" | "connected"
  const [incomingCallerName, setIncomingCallerName] = useState("");
  const [callMedium, setCallMedium] = useState("voice"); // "voice" | "video"
  const isVideoCall = callMedium === "video";
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [facingMode, setFacingMode] = useState("user"); // "user" | "environment"
  const [ringMuted, setRingMuted] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(true);
  const [callSeconds, setCallSeconds] = useState(0);
  const [activeParticipants, setActiveParticipants] = useState([]);
  const [participantNames, setParticipantNames] = useState({});

  const pcRef = useRef(null);
  const meshPeersRef = useRef(new Map());
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const originalVideoTrackRef = useRef(null);
  const processedCandidatesRef = useRef(new Set());
  const declinedCallIdsRef = useRef(new Set());
  const callTimerRef = useRef(null);
  const ringIntervalRef = useRef(null);
  const ringTimeoutRef = useRef(null);
  const callArrivedAtRef = useRef(0);
  const connectedAtRef = useRef(0);
  const callInitiatorRef = useRef({ uid: "", name: "" });
  const loggedCallSessionsRef = useRef(new Set());

  const stopRingingLoop = useCallback(() => {
    if (ringIntervalRef.current) {
      clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
  }, []);

  const cleanupCallResources = useCallback(() => {
    if (callTimerRef.current) {
      clearInterval(callTimerRef.current);
      callTimerRef.current = null;
    }
    stopRingingLoop();
    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => {
        try { t.stop(); } catch {}
      });
      localStreamRef.current = null;
    }
    if (pcRef.current) {
      try { pcRef.current.close(); } catch {}
      pcRef.current = null;
    }
    meshPeersRef.current.forEach((peerPc) => {
      try { peerPc.close(); } catch {}
    });
    meshPeersRef.current.clear();
    if (remoteAudioRef.current) {
      try { remoteAudioRef.current.srcObject = null; } catch {}
    }
    if (localVideoRef.current) {
      try { localVideoRef.current.srcObject = null; } catch {}
    }
    if (remoteVideoRef.current) {
      try { remoteVideoRef.current.srcObject = null; } catch {}
    }
    remoteStreamRef.current = null;
    originalVideoTrackRef.current = null;
    processedCandidatesRef.current.clear();
    setIsMuted(false);
    setIsCameraOff(false);
    setIsScreenSharing(false);
    setFacingMode("user");
    setCallMedium("voice");
    setRingMuted(false);
    setIsFullScreen(true);
    setCallSeconds(0);
    setCallState("idle");
  }, [stopRingingLoop]);

  useEffect(() => {
    return () => {
      cleanupCallResources();
    };
  }, [conversationId, cleanupCallResources]);
  // Reactive DOM mount hook: binds local and remote media streams whenever DOM video/audio elements mount
  useEffect(() => {
    if (callState === "calling" || callState === "connected") {
      if (isVideoCall && localStreamRef.current && localVideoRef.current) {
        if (localVideoRef.current.srcObject !== localStreamRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
          localVideoRef.current.play().catch(() => {});
        }
      }
      if (remoteStreamRef.current) {
        if (remoteAudioRef.current && remoteAudioRef.current.srcObject !== remoteStreamRef.current) {
          remoteAudioRef.current.srcObject = remoteStreamRef.current;
          remoteAudioRef.current.play().catch(() => {});
        }
        if (isVideoCall && remoteVideoRef.current && remoteVideoRef.current.srcObject !== remoteStreamRef.current) {
          remoteVideoRef.current.srcObject = remoteStreamRef.current;
          remoteVideoRef.current.play().catch(() => {});
        }
      }
    }
  }, [callState, isVideoCall]);


  const startCallDurationTimer = useCallback(() => {
    if (callTimerRef.current) clearInterval(callTimerRef.current);
    const startedAt = Date.now();
    connectedAtRef.current = startedAt;
    setCallSeconds(0);
    callTimerRef.current = setInterval(() => {
      setCallSeconds(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    }, 1000);
  }, []);

  const createPeerConnection = useCallback((role) => {
    const pc = new RTCPeerConnection(RTC_ICE_SERVERS);
    const callDocRef = doc(db, "calls", conversationId);

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        const serialized = {
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid,
          sdpMLineIndex: event.candidate.sdpMLineIndex
        };
        const field = role === "caller" ? "callerCandidates" : "calleeCandidates";
        updateDoc(callDocRef, {
          [field]: arrayUnion(serialized),
          updatedAt: serverTimestamp()
        }).catch(() => {});
      }
    };

    pc.ontrack = (event) => {
      const [remoteStream] = event.streams;
      if (remoteStream) {
        remoteStreamRef.current = remoteStream;
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = remoteStream;
          remoteAudioRef.current.play().catch(() => {});
        }
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = remoteStream;
          remoteVideoRef.current.play().catch(() => {});
        }
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        stopRingingLoop();
        if (ringTimeoutRef.current) {
          clearTimeout(ringTimeoutRef.current);
          ringTimeoutRef.current = null;
        }
        setCallState("connected");
        setIsFullScreen(true);
        startCallDurationTimer();
      } else if (["disconnected", "failed", "closed"].includes(pc.connectionState) && !isGroup) {
        cleanupCallResources();
      }
    };

    pcRef.current = pc;
    return pc;
  }, [conversationId, isGroup, cleanupCallResources, startCallDurationTimer, stopRingingLoop]);

  // Listen to calls/{conversationId} for 1-to-1 and Group Voice Calls
  useEffect(() => {
    if (!conversationId || !myUid) return undefined;
    const callDocRef = doc(db, "calls", conversationId);

    const unsub = onSnapshot(callDocRef, async (snap) => {
      if (!snap.exists()) {
        if (callState !== "idle") cleanupCallResources();
        return;
      }
      const data = snap.data() || {};
      const updatedMs = toMillis(data.updatedAt || data.createdAt) || Date.now();
      const isFresh = Date.now() - updatedMs < 90000;
      const callSessionKey = `${conversationId}_${toMillis(data.createdAt) || ""}`;

      if (data.callerId) {
        callInitiatorRef.current = {
          uid: data.callerId,
          name: data.callerName || otherName || "Silent Key User"
        };
      }
      if (!callArrivedAtRef.current) {
        callArrivedAtRef.current = toMillis(data.createdAt) || Date.now();
      }
      const currentActive = Array.isArray(data.activeParticipants) ? data.activeParticipants : [];
      setActiveParticipants(currentActive);
      if (data.participantNames && typeof data.participantNames === "object") {
        setParticipantNames(data.participantNames);
      }

      // 1. Incoming ringing call for receiver (1-to-1 or Group)
      const isActiveCall = data.status === "ringing" || (isGroup && data.status === "connected" && currentActive.length > 0);
      const iAlreadyDeclined = declinedCallIdsRef.current.has(callSessionKey) || (Array.isArray(data.declinedBy) && data.declinedBy.includes(myUid));
      const iAmInCall = currentActive.includes(myUid) || callState === "connected" || callState === "calling";

      if (isActiveCall && data.callerId && data.callerId !== myUid && isFresh && !iAlreadyDeclined && !iAmInCall) {
        if (callState === "idle") {
          const callerLabel = data.callerName || otherName || "Contact";
          const incomingMedium = data.callMedium === "video" ? "video" : "voice";
          setCallMedium(incomingMedium);
          setIncomingCallerName(callerLabel);
          setRingMuted(false);
          setIsFullScreen(true);
          setCallState("incoming");

          // Start repetitive ringtone & notification every 2.4 seconds until receiver Mutes, Answers, or Hangs Up
          playSynthesizedRingTone(true);
          showMessageNotification({
            title: isGroup
              ? `${data.callMedium === "video" ? "📹" : "📞"} Incoming Group ${data.callMedium === "video" ? "Video" : "Voice"} Call (${otherName})`
              : `${data.callMedium === "video" ? "📹" : "📞"} Incoming ${data.callMedium === "video" ? "Video" : "Voice"} Call`,
            body: `${callerLabel} is calling you on Silent Key…`,
            url: `/chat/${conversationId}`,
            tag: `sk-call-${conversationId}`
          });
          stopRingingLoop();
          ringIntervalRef.current = setInterval(() => {
            playSynthesizedRingTone(true);
            showMessageNotification({
              title: isGroup
                ? `${data.callMedium === "video" ? "📹" : "📞"} Incoming Group ${data.callMedium === "video" ? "Video" : "Voice"} Call (${otherName})`
                : `${data.callMedium === "video" ? "📹" : "📞"} Incoming ${data.callMedium === "video" ? "Video" : "Voice"} Call`,
              body: `${callerLabel} is calling… Tap to Answer, Mute, or Hang Up.`,
              url: `/chat/${conversationId}`,
              tag: `sk-call-${conversationId}`
            });
          }, 2400);
        }
        return;
      }

      // 2. Caller receives answer from callee
      if (data.status === "connected" && data.callerId === myUid && data.answer && pcRef.current) {
        if (!pcRef.current.currentRemoteDescription) {
          try {
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.answer));
            stopRingingLoop();
            setCallState("connected");
            setIsFullScreen(true);
            startCallDurationTimer();
          } catch {}
        }
      }

      // 3. Exchange ICE candidates
      if (pcRef.current && pcRef.current.remoteDescription) {
        const remoteList = data.callerId === myUid ? (data.calleeCandidates || []) : (data.callerCandidates || []);
        for (const cand of remoteList) {
          const key = cand?.candidate;
          if (key && !processedCandidatesRef.current.has(key)) {
            processedCandidatesRef.current.add(key);
            try {
              await pcRef.current.addIceCandidate(new RTCIceCandidate(cand));
            } catch {}
          }
        }
      }

      // 4. Call ended or declined
      if (data.status === "ended" || (!isGroup && data.status === "declined") || (isGroup && data.status === "connected" && currentActive.length === 0)) {
        if (callState !== "idle") {
          if (data.status === "declined" && data.callerId === myUid && !isGroup) {
            onToast?.({ type: "info", message: "📞 Voice call was declined." });
          }
          cleanupCallResources();
        }
      }
    }, () => {});

    return () => unsub();
  }, [conversationId, myUid, isGroup, callState, otherName, cleanupCallResources, startCallDurationTimer, stopRingingLoop, onToast]);

  // Receiver presses "Mute Ring": silences repetitive notification & exits Full-Screen while keeping call bar visible
  const muteIncomingRing = useCallback(() => {
    stopRingingLoop();
    setRingMuted(true);
    setIsFullScreen(false);
    onToast?.({ type: "info", message: "🔇 Ringtone muted. You can still Answer or Hang Up from the top bar." });
  }, [stopRingingLoop, onToast]);

  // Start an outgoing 1-to-1 or Group Call (Voice or Video, max 8 participants)
  const startVoiceCall = async (options = {}) => {
    if (!conversationId || !myUid) return;
    const isVideo = Boolean(options && (options.isVideo || options.callMedium === "video"));
    const medium = isVideo ? "video" : "voice";
    setCallMedium(medium);

    try {
      const callDocRef = doc(db, "calls", conversationId);
      if (isGroup) {
        const existingSnap = await getDoc(callDocRef).catch(() => null);
        if (existingSnap?.exists()) {
          const existingData = existingSnap.data() || {};
          const activeList = Array.isArray(existingData.activeParticipants) ? existingData.activeParticipants : [];
          if ((existingData.status === "ringing" || existingData.status === "connected") && activeList.length >= MAX_GROUP_CALL_PARTICIPANTS && !activeList.includes(myUid)) {
            onToast?.({ type: "error", message: `⚠️ Group call is full (maximum ${MAX_GROUP_CALL_PARTICIPANTS} people at a time).` });
            return;
          }
        }
      }

      const mediaConstraints = {
        audio: {
          echoCancellation: { ideal: true },
          noiseSuppression: { ideal: true },
          autoGainControl: { ideal: true },
          sampleRate: { ideal: 48000 },
          channelCount: { ideal: 1 }
        },
        video: isVideo ? {
          width: { ideal: 1920, min: 1280 },
          height: { ideal: 1080, min: 720 },
          frameRate: { ideal: 30, min: 24 },
          facingMode: facingMode || "user"
        } : false
      };
      const stream = await navigator.mediaDevices.getUserMedia(mediaConstraints);
      localStreamRef.current = stream;
      if (isVideo && localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        localVideoRef.current.play().catch(() => {});
      }
      setIsFullScreen(true);
      setCallState("calling");

      const pc = createPeerConnection("caller");
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      if (isVideo) {
        const videoSender = pc.getSenders().find((s) => s.track && s.track.kind === "video");
        if (videoSender && videoSender.getParameters) {
          const params = videoSender.getParameters();
          if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
          params.encodings[0].maxBitrate = 2500000;
          params.encodings[0].maxFramerate = 30;
          params.degradationPreference = "maintain-resolution";
          videoSender.setParameters(params).catch(() => {});
        }
      }

      const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: isVideo });
      await pc.setLocalDescription(offer);

      const initialParticipants = [myUid];
      const namesMap = { [myUid]: myName || "Silent Key User" };

      // Everyone who may see/ring for this call = the conversation's members.
      // Firestore rules require this to match the conversation's participants.
      let callParticipants = isGroup ? [myUid] : [myUid, otherUid].filter(Boolean);
      try {
        const convSnap = await getDoc(doc(db, "conversations", conversationId));
        const convParticipants = convSnap.exists() ? convSnap.data()?.participants : null;
        if (Array.isArray(convParticipants) && convParticipants.length > 0) {
          callParticipants = convParticipants;
        }
      } catch {}
      callArrivedAtRef.current = Date.now();
      connectedAtRef.current = 0;
      callInitiatorRef.current = { uid: myUid, name: myName || "Silent Key User" };

      await setDoc(callDocRef, {
        conversationId,
        participants: callParticipants,
        type: isGroup ? "group" : "private",
        callMedium: medium,
        callerId: myUid,
        callerName: myName || "Silent Key User",
        calleeId: isGroup ? "GROUP" : (otherUid || ""),
        status: "ringing",
        activeParticipants: initialParticipants,
        participantNames: namesMap,
        declinedBy: [],
        offer: { type: offer.type, sdp: offer.sdp },
        answer: null,
        callerCandidates: [],
        calleeCandidates: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      setActiveParticipants(initialParticipants);
      setParticipantNames(namesMap);

      playSynthesizedRingTone(false);
      stopRingingLoop();
      ringIntervalRef.current = setInterval(() => playSynthesizedRingTone(false), 3000);
      ringTimeoutRef.current = setTimeout(() => {
        if (pcRef.current && pcRef.current.connectionState !== "connected") {
          endVoiceCall("unanswered");
        }
      }, 40000);
    } catch {
      cleanupCallResources();
      onToast?.({ type: "error", message: "Microphone permission is required for Voice Calls." });
    }
  };

  // Accept an incoming 1-to-1 or Group Voice Call (Enforces max 8 participants in Group Calls)
  const acceptVoiceCall = async () => {
    if (!conversationId || !myUid) return;
    try {
      stopRingingLoop();
      const callDocRef = doc(db, "calls", conversationId);
      const snap = await getDoc(callDocRef);
      const data = snap.data();
      if (!data?.offer) {
        cleanupCallResources();
        return;
      }

      const currentActive = Array.isArray(data.activeParticipants) ? data.activeParticipants : [data.callerId].filter(Boolean);
      if (!currentActive.includes(myUid) && currentActive.length >= MAX_GROUP_CALL_PARTICIPANTS) {
        onToast?.({ type: "error", message: `⚠️ Cannot join: Group voice call is limited to ${MAX_GROUP_CALL_PARTICIPANTS} people at a time.` });
        cleanupCallResources();
        return;
      }

      const isVideo = data.callMedium === "video";
      setCallMedium(isVideo ? "video" : "voice");

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: isVideo ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" } : false
      });
      localStreamRef.current = stream;
      if (isVideo && localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        localVideoRef.current.play().catch(() => {});
      }

      const pc = createPeerConnection("callee");
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      if (isVideo) {
        const videoSender = pc.getSenders().find((s) => s.track && s.track.kind === "video");
        if (videoSender && videoSender.getParameters) {
          const params = videoSender.getParameters();
          if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
          params.encodings[0].maxBitrate = 2500000;
          params.encodings[0].maxFramerate = 30;
          params.degradationPreference = "maintain-resolution";
          videoSender.setParameters(params).catch(() => {});
        }
      }

      await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      for (const cand of data.callerCandidates || []) {
        if (cand?.candidate && !processedCandidatesRef.current.has(cand.candidate)) {
          processedCandidatesRef.current.add(cand.candidate);
          try {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          } catch {}
        }
      }

      const updatedParticipants = currentActive.includes(myUid)
        ? currentActive
        : [...currentActive, myUid].slice(0, MAX_GROUP_CALL_PARTICIPANTS);
      const updatedNames = {
        ...(data.participantNames || {}),
        [myUid]: myName || "Silent Key User"
      };

      await updateDoc(callDocRef, {
        status: "connected",
        activeParticipants: updatedParticipants,
        participantNames: updatedNames,
        answer: { type: answer.type, sdp: answer.sdp },
        updatedAt: serverTimestamp()
      });

      setActiveParticipants(updatedParticipants);
      setParticipantNames(updatedNames);
      setIsFullScreen(true);
      setCallState("connected");
      startCallDurationTimer();
    } catch {
      cleanupCallResources();
      onToast?.({ type: "error", message: "Could not connect voice call. Check microphone permissions." });
    }
  };

  // Decline / Hang Up incoming call
  const declineVoiceCall = async () => {
    stopRingingLoop();
    try {
      const callDocRef = doc(db, "calls", conversationId);
      const snap = await getDoc(callDocRef).catch(() => null);
      if (snap?.exists()) {
        const data = snap.data() || {};
        const createdMs = toMillis(data.createdAt) || callArrivedAtRef.current || Date.now();
        const callSessionKey = `${conversationId}_${createdMs}`;
        declinedCallIdsRef.current.add(callSessionKey);
        if (isGroup) {
          await updateDoc(callDocRef, {
            declinedBy: arrayUnion(myUid),
            updatedAt: serverTimestamp()
          });
        } else {
          await updateDoc(callDocRef, {
            status: "declined",
            updatedAt: serverTimestamp()
          });
          if (!loggedCallSessionsRef.current.has(callSessionKey)) {
            loggedCallSessionsRef.current.add(callSessionKey);
            const logMsg = formatCallLogMessage({
              callType: "private",
              callMedium: data.callMedium || callMedium || "voice",
              callerId: data.callerId || callInitiatorRef.current.uid || "",
              callerName: data.callerName || callInitiatorRef.current.name || otherName || "Contact",
              status: "declined",
              durationSeconds: 0,
              arrivedAtMs: createdMs,
              endedAtMs: Date.now(),
              participantsCount: 1
            });
            onLogCallMessage?.(logMsg);
          }
        }
      }
    } catch {}
    callArrivedAtRef.current = 0;
    connectedAtRef.current = 0;
    cleanupCallResources();
  };

  // End or leave active voice call and log call details message in chat
  const endVoiceCall = async (reason = "ended") => {
    stopRingingLoop();
    const endedMs = Date.now();
    const arrivedMs = callArrivedAtRef.current || (connectedAtRef.current || endedMs);
    const computedDuration = (callState === "connected" || connectedAtRef.current > 0)
      ? Math.max(1, callSeconds || Math.round((endedMs - (connectedAtRef.current || arrivedMs)) / 1000))
      : 0;
    let shouldLogCall = false;
    let callerUidToLog = callInitiatorRef.current.uid || myUid;
    let callerNameToLog = callInitiatorRef.current.name || myName || "Silent Key User";
    let peakParticipants = Math.max(1, activeParticipants.length);

    try {
      const callDocRef = doc(db, "calls", conversationId);
      const snap = await getDoc(callDocRef).catch(() => null);
      const data = snap?.exists() ? (snap.data() || {}) : {};
      if (data.callerId) callerUidToLog = data.callerId;
      if (data.callerName) callerNameToLog = data.callerName;
      const createdMs = toMillis(data.createdAt) || arrivedMs;
      const callSessionKey = `${conversationId}_${createdMs}`;

      if (isGroup && callState === "connected") {
        const remaining = activeParticipants.filter((u) => u !== myUid);
        if (remaining.length === 0) {
          await updateDoc(callDocRef, {
            status: "ended",
            activeParticipants: [],
            updatedAt: serverTimestamp()
          });
          if (!loggedCallSessionsRef.current.has(callSessionKey)) {
            loggedCallSessionsRef.current.add(callSessionKey);
            shouldLogCall = true;
          }
        } else {
          await updateDoc(callDocRef, {
            activeParticipants: arrayRemove(myUid),
            updatedAt: serverTimestamp()
          });
        }
      } else {
        await updateDoc(callDocRef, {
          status: "ended",
          activeParticipants: [],
          updatedAt: serverTimestamp()
        });
        if (!loggedCallSessionsRef.current.has(callSessionKey)) {
          loggedCallSessionsRef.current.add(callSessionKey);
          shouldLogCall = true;
        }
      }

      if (shouldLogCall && onLogCallMessage) {
        const finalStatus = computedDuration > 0
          ? "completed"
          : (reason === "unanswered" ? "missed" : "missed");
        const logPayload = formatCallLogMessage({
          callType: isGroup ? "group" : "private",
          callMedium: data.callMedium || callMedium || "voice",
          callerId: callerUidToLog,
          callerName: callerNameToLog,
          status: finalStatus,
          durationSeconds: computedDuration,
          arrivedAtMs: createdMs,
          endedAtMs: endedMs,
          participantsCount: peakParticipants
        });
        onLogCallMessage(logPayload);
      }
    } catch {}
    if (reason === "unanswered") {
      onToast?.({ type: "info", message: "📞 No answer." });
    }
    callArrivedAtRef.current = 0;
    connectedAtRef.current = 0;
    cleanupCallResources();
  };

  const toggleMute = () => {
    if (!localStreamRef.current) return;
    const nextMuted = !isMuted;
    localStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
  };
  // Toggle camera video track on / off
  const toggleCamera = () => {
    if (!localStreamRef.current) return;
    const videoTracks = localStreamRef.current.getVideoTracks();
    if (videoTracks.length === 0) return;
    const nextState = !isCameraOff;
    videoTracks.forEach((t) => {
      t.enabled = !nextState;
    });
    setIsCameraOff(nextState);
    onToast?.({ type: "info", message: nextState ? "📷 Camera turned off." : "📷 Camera turned on." });
  };

  // Flip camera between front (user) and rear (environment) on mobile
  const flipCamera = async () => {
    if (!localStreamRef.current || !pcRef.current) return;
    const nextMode = facingMode === "user" ? "environment" : "user";
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: nextMode }
      });
      const newVideoTrack = newStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      const sender = pcRef.current.getSenders().find((s) => s.track && s.track.kind === "video");
      if (sender) {
        await sender.replaceTrack(newVideoTrack);
      }
      const oldTracks = localStreamRef.current.getVideoTracks();
      oldTracks.forEach((t) => {
        t.stop();
        localStreamRef.current.removeTrack(t);
      });
      localStreamRef.current.addTrack(newVideoTrack);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      setFacingMode(nextMode);
      onToast?.({ type: "success", message: nextMode === "user" ? "🔄 Switched to front camera." : "🔄 Switched to rear camera." });
    } catch {
      onToast?.({ type: "error", message: "Could not switch camera facing mode." });
    }
  };

  // Toggle Screen Sharing via navigator.mediaDevices.getDisplayMedia
  const toggleScreenShare = async () => {
    if (!pcRef.current) return;
    if (isScreenSharing) {
      // Revert back to camera
      if (originalVideoTrackRef.current) {
        const sender = pcRef.current.getSenders().find((s) => s.track && s.track.kind === "video");
        if (sender) {
          await sender.replaceTrack(originalVideoTrackRef.current);
        }
        if (localStreamRef.current) {
          localStreamRef.current.getVideoTracks().forEach((t) => t.stop());
          localStreamRef.current.addTrack(originalVideoTrackRef.current);
        }
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
        }
        originalVideoTrackRef.current = null;
      }
      setIsScreenSharing(false);
      onToast?.({ type: "info", message: "🖥️ Screen sharing ended." });
      return;
    }

    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        onToast?.({ type: "error", message: "Screen sharing is not supported on this device/browser." });
        return;
      }
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return;

      const sender = pcRef.current.getSenders().find((s) => s.track && s.track.kind === "video");
      const currentCameraTrack = localStreamRef.current?.getVideoTracks()[0] || null;
      if (currentCameraTrack) {
        originalVideoTrackRef.current = currentCameraTrack;
      }

      if (sender) {
        await sender.replaceTrack(screenTrack);
      } else {
        pcRef.current.addTrack(screenTrack, localStreamRef.current);
      }

      screenTrack.onended = () => {
        toggleScreenShare().catch(() => {});
      };

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = displayStream;
      }
      setIsScreenSharing(true);
      onToast?.({ type: "success", message: "🖥️ Screen sharing active!" });
    } catch {
      // User cancelled picker
    }
  };


  return {
    callState,
    incomingCallerName,
    isMuted,
    ringMuted,
    isFullScreen,
    setIsFullScreen,
    callSeconds,
    activeParticipants,
    participantNames,
    remoteAudioRef,
    startVoiceCall,
    acceptVoiceCall,
    declineVoiceCall,
    endVoiceCall,
    toggleMute,
    toggleCamera,
    flipCamera,
    toggleScreenShare,
    muteIncomingRing,
    callMedium,
    isVideoCall: callMedium === "video",
    isCameraOff,
    isScreenSharing,
    localVideoRef,
    remoteVideoRef
  };
}

export function VoiceCallBanner({
  callState,
  isGroup = false,
  callMedium = "voice",
  isVideoCall = false,
  peerName,
  incomingCallerName,
  isMuted,
  isCameraOff = false,
  isScreenSharing = false,
  ringMuted = false,
  isFullScreen = true,
  onToggleFullScreen,
  callSeconds,
  activeParticipants = [],
  participantNames = {},
  remoteAudioRef,
  localVideoRef,
  remoteVideoRef,
  onAccept,
  onDecline,
  onEnd,
  onToggleMute,
  onToggleCamera,
  onFlipCamera,
  onToggleScreenShare,
  onMuteIncomingRing
}) {
  const fmtTime = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const participantCount = Math.max(1, activeParticipants.length);
  const showFullScreenModal =
    callState !== "idle" &&
    isFullScreen &&
    !(callState === "incoming" && ringMuted);

  return _jsxs("div", {
    children: [
      _jsx("audio", { ref: remoteAudioRef, autoPlay: true, playsInline: true, style: { display: "none" } }),

      // 1. FULL-SCREEN CALL OVERLAY (Shown when Calling, Connected, or Incoming before Mute Ring is pressed)
      showFullScreenModal &&
        _jsxs("div", {
          className: "sk-fullscreen-call-overlay",
          style: {
            position: "fixed",
            inset: 0,
            zIndex: 999999,
            background: isVideoCall ? "#050807" : "radial-gradient(circle at 50% 35%, #112620 0%, #070b0a 100%)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "24px 20px 32px",
            boxSizing: "border-box",
            color: "#f8fafc",
            overflow: "hidden"
          },
          children: [
            // Full-Screen Remote Video Feed (when Video Call is active)
            isVideoCall && (callState === "connected" || callState === "calling") &&
              _jsx("video", {
                ref: remoteVideoRef,
                autoPlay: true,
                playsInline: true,
                style: {
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  zIndex: 1,
                  background: "#030706"
                }
              }),

            // Floating Picture-in-Picture Local Camera Preview
            isVideoCall && (callState === "connected" || callState === "calling") &&
              _jsxs("div", {
                style: {
                  position: "absolute",
                  top: "20px",
                  right: "20px",
                  width: "128px",
                  height: "172px",
                  borderRadius: "14px",
                  overflow: "hidden",
                  border: "2px solid #10b981",
                  boxShadow: "0 10px 30px rgba(0,0,0,0.7)",
                  zIndex: 15,
                  background: "#0f172a",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center"
                },
                children: [
                  _jsx("video", {
                    ref: localVideoRef,
                    autoPlay: true,
                    playsInline: true,
                    muted: true,
                    style: {
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      display: isCameraOff ? "none" : "block"
                    }
                  }),
                  isCameraOff &&
                    _jsx("div", {
                      style: { color: "#94a3b8", fontSize: "11px", fontWeight: 700, textAlign: "center", padding: "6px" },
                      children: "📷 Camera Off"
                    })
                ]
              }),
            // Top Status Header
            _jsxs("div", {
              style: {
                width: "100%",
                maxWidth: "680px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                zIndex: 10,
                position: "relative"
              },
              children: [
                _jsxs("div", {
                  style: { display: "flex", alignItems: "center", gap: "8px" },
                  children: [
                    _jsx("span", {
                      style: {
                        padding: "4px 10px",
                        borderRadius: "999px",
                        background: "rgba(16, 185, 129, 0.18)",
                        border: "1px solid rgba(52, 211, 153, 0.4)",
                        color: "#34d399",
                        fontSize: "11.5px",
                        fontWeight: 700
                      },
                      children: "🔒 DTLS-SRTP End-to-End Encrypted"
                    }),
                    isGroup &&
                      _jsxs("span", {
                        style: {
                          padding: "4px 10px",
                          borderRadius: "999px",
                          background: "rgba(255, 255, 255, 0.08)",
                          color: "#e2e8f0",
                          fontSize: "11.5px",
                          fontWeight: 700
                        },
                        children: [participantCount, " / ", MAX_GROUP_CALL_PARTICIPANTS, " Joined"]
                      })
                  ]
                }),
                (callState === "calling" || callState === "connected") &&
                  _jsx("button", {
                    type: "button",
                    className: "ghost sm",
                    onClick: () => onToggleFullScreen?.(false),
                    children: "🗕 Minimize"
                  })
              ]
            }),

            // Center Stage (Shows Avatar & Ringing on Voice Calls, and unobtrusive floating pill on active Video Calls)
            _jsxs("div", {
              style: {
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "14px",
                textAlign: "center",
                maxWidth: "640px",
                width: "100%",
                zIndex: 10,
                position: "relative"
              },
              children: [
                // In active video calls: show ONLY a compact floating top badge so video is completely unobstructed!
                isVideoCall && callState === "connected" ? (
                  _jsxs("div", {
                    style: {
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "8px 18px",
                      borderRadius: "999px",
                      background: "rgba(0, 0, 0, 0.55)",
                      backdropFilter: "blur(10px)",
                      border: "1px solid rgba(52, 211, 153, 0.45)",
                      color: "#f8fafc",
                      fontSize: "14px",
                      fontWeight: 700
                    },
                    children: [
                      _jsx("span", { style: { color: "#34d399", fontSize: "12px" }, children: "● Live Video" }),
                      _jsx("span", { style: { opacity: 0.6 }, children: "•" }),
                      _jsx("span", { children: peerName }),
                      _jsx("span", { style: { opacity: 0.6 }, children: "•" }),
                      _jsx("span", { style: { color: "#34d399", fontFamily: "monospace" }, children: fmtTime(callSeconds) })
                    ]
                  })
                ) : (
                  // Voice Calls & Ringing State: Render avatar circle with live green pulse
                  _jsxs(_Fragment, {
                    children: [
                      _jsx("div", {
                        style: {
                          width: "108px",
                          height: "108px",
                          borderRadius: "50%",
                          background: "rgba(16, 185, 129, 0.16)",
                          border: "3px solid #10b981",
                          boxShadow: callState === "connected"
                            ? "0 0 0 16px rgba(16, 185, 129, 0.12), 0 0 48px rgba(16, 185, 129, 0.45)"
                            : "0 0 0 14px rgba(16, 185, 129, 0.08), 0 0 42px rgba(16, 185, 129, 0.35)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: "44px",
                          transition: "box-shadow 0.3s ease"
                        },
                        children: callState === "connected" ? (isVideoCall ? "📹" : "🎙️") : (isVideoCall ? "📹" : "📞")
                      }),
                      _jsxs("div", {
                        children: [
                          _jsx("h2", {
                            style: { margin: "0 0 6px", fontSize: "26px", fontWeight: 800, color: "#ffffff" },
                            children: peerName
                          }),
                          _jsx("div", {
                            style: { fontSize: "15px", color: "#34d399", fontWeight: 700 },
                            children:
                              callState === "incoming"
                                ? isGroup
                                  ? `Incoming Group ${isVideoCall ? "Video" : "Voice"} Call from ${incomingCallerName || peerName}…`
                                  : `Incoming ${isVideoCall ? "Video" : "Voice"} Call from ${incomingCallerName || peerName}…`
                                : callState === "calling"
                                  ? isGroup
                                    ? `Ringing Group Members… (Max 8 participants)`
                                    : `Calling ${peerName}… (Ringing)`
                                  : `${fmtTime(callSeconds)} • Connected`
                          })
                        ]
                      }),
                      // Active Participants Grid
                      activeParticipants.length > 0 &&
                        _jsx("div", {
                          style: {
                            display: "flex",
                            flexWrap: "wrap",
                            justifyContent: "center",
                            gap: "10px",
                            marginTop: "8px"
                          },
                          children: activeParticipants.slice(0, MAX_GROUP_CALL_PARTICIPANTS).map((uid) =>
                            _jsxs(
                              "div",
                              {
                                style: {
                                  padding: "7px 12px",
                                  borderRadius: "10px",
                                  background: "rgba(255, 255, 255, 0.08)",
                                  border: "1px solid rgba(52, 211, 153, 0.3)",
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "7px",
                                  fontSize: "12px",
                                  fontWeight: 600
                                },
                                children: [
                                  _jsx("span", { style: { color: "#10b981" }, children: "●" }),
                                  _jsx("span", { children: participantNames[uid] || "Participant" })
                                ]
                              },
                              uid
                            )
                          )
                        })
                    ]
                  })
                )
              ]
            }),

            // Bottom Action Controls
            _jsxs("div", {
              style: {
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "12px",
                flexWrap: "wrap",
                zIndex: 10,
                position: "relative"
              },
              children: [
                callState === "incoming" ? [
                  _jsx(
                    "button",
                    {
                      type: "button",
                      onClick: onMuteIncomingRing,
                      style: {
                        padding: "14px 24px",
                        borderRadius: "999px",
                        background: "rgba(255, 255, 255, 0.12)",
                        border: "1px solid rgba(255, 255, 255, 0.25)",
                        color: "#ffffff",
                        fontSize: "15px",
                        fontWeight: 700,
                        cursor: "pointer"
                      },
                      children: "🔇 Mute"
                    },
                    "mute-ring"
                  ),
                  _jsx(
                    "button",
                    {
                      type: "button",
                      onClick: onAccept,
                      style: {
                        padding: "14px 28px",
                        borderRadius: "999px",
                        background: "#10b981",
                        border: "none",
                        color: "#04130d",
                        fontSize: "15px",
                        fontWeight: 800,
                        cursor: "pointer",
                        boxShadow: "0 6px 20px rgba(16, 185, 129, 0.45)"
                      },
                      children: "🟢 Answer"
                    },
                    "answer-call"
                  ),
                  _jsx(
                    "button",
                    {
                      type: "button",
                      onClick: onDecline,
                      style: {
                        padding: "14px 26px",
                        borderRadius: "999px",
                        background: "#ef4444",
                        border: "none",
                        color: "#ffffff",
                        fontSize: "15px",
                        fontWeight: 800,
                        cursor: "pointer",
                        boxShadow: "0 6px 20px rgba(239, 68, 68, 0.4)"
                      },
                      children: "🔴 Hang Up"
                    },
                    "decline-call"
                  )
                ] : [
                  callState === "connected" &&
                    _jsx(
                      "button",
                      {
                        type: "button",
                        onClick: onToggleMute,
                        style: {
                          padding: "12px 20px",
                          borderRadius: "999px",
                          background: isMuted ? "rgba(245, 158, 11, 0.3)" : "rgba(255, 255, 255, 0.14)",
                          border: "1px solid rgba(255, 255, 255, 0.25)",
                          color: "#ffffff",
                          fontSize: "14px",
                          fontWeight: 700,
                          cursor: "pointer"
                        },
                        children: isMuted ? "🔇 Unmute Mic" : "🎙️ Mute Mic"
                      },
                      "toggle-mic"
                    ),
                  isVideoCall && callState === "connected" &&
                    _jsx(
                      "button",
                      {
                        type: "button",
                        onClick: onToggleCamera,
                        style: {
                          padding: "12px 20px",
                          borderRadius: "999px",
                          background: isCameraOff ? "rgba(239, 68, 68, 0.3)" : "rgba(255, 255, 255, 0.14)",
                          border: "1px solid rgba(255, 255, 255, 0.25)",
                          color: "#ffffff",
                          fontSize: "14px",
                          fontWeight: 700,
                          cursor: "pointer"
                        },
                        children: isCameraOff ? "📹 Camera On" : "🚫 Camera Off"
                      },
                      "toggle-cam"
                    ),
                  isVideoCall && callState === "connected" &&
                    _jsx(
                      "button",
                      {
                        type: "button",
                        onClick: onFlipCamera,
                        style: {
                          padding: "12px 18px",
                          borderRadius: "999px",
                          background: "rgba(255, 255, 255, 0.14)",
                          border: "1px solid rgba(255, 255, 255, 0.25)",
                          color: "#ffffff",
                          fontSize: "14px",
                          fontWeight: 700,
                          cursor: "pointer"
                        },
                        children: "🔄 Flip"
                      },
                      "flip-cam"
                    ),
                  isVideoCall && callState === "connected" &&
                    _jsx(
                      "button",
                      {
                        type: "button",
                        onClick: onToggleScreenShare,
                        style: {
                          padding: "12px 18px",
                          borderRadius: "999px",
                          background: isScreenSharing ? "rgba(56, 189, 248, 0.3)" : "rgba(255, 255, 255, 0.14)",
                          border: "1px solid rgba(56, 189, 248, 0.4)",
                          color: isScreenSharing ? "#38bdf8" : "#ffffff",
                          fontSize: "14px",
                          fontWeight: 700,
                          cursor: "pointer"
                        },
                        children: isScreenSharing ? "🖥️ Stop Share" : "🖥️ Share"
                      },
                      "toggle-screen"
                    ),
                  _jsx(
                    "button",
                    {
                      type: "button",
                      onClick: () => onEnd("ended"),
                      style: {
                        padding: "14px 28px",
                        borderRadius: "999px",
                        background: "#ef4444",
                        border: "none",
                        color: "#ffffff",
                        fontSize: "15px",
                        fontWeight: 800,
                        cursor: "pointer",
                        boxShadow: "0 6px 20px rgba(239, 68, 68, 0.4)"
                      },
                      children: "🔴 Hang Up"
                    },
                    "end-call"
                  )
                ]
              ]
            })
          ]
        }),

      // 2. COMPACT TOP BAR (Shown when Receiver pressed Mute Ring, or when Active Call is Minimized)
      callState !== "idle" &&
        !showFullScreenModal &&
        _jsxs("div", {
          className: "sk-voice-call-bar",
          style: {
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            padding: "10px 16px",
            background: callState === "incoming" ? "rgba(16, 185, 129, 0.18)" : "var(--surface2, #161c19)",
            borderBottom: "1px solid var(--primary, #10b981)",
            zIndex: 25
          },
          children: [
            _jsxs("div", {
              style: { display: "flex", alignItems: "center", gap: "10px" },
              children: [
                _jsx("span", {
                  style: { fontSize: "18px" },
                  children: callState === "connected" ? "🔒📞" : "🔇📲"
                }),
                _jsxs("div", {
                  children: [
                    _jsx("div", {
                      style: { fontWeight: 700, fontSize: "13.5px", color: "var(--text, #fff)" },
                      children:
                        callState === "incoming"
                          ? `Incoming Voice Call from ${incomingCallerName || peerName} (Ring Muted)`
                          : callState === "calling"
                            ? `Calling ${peerName}…`
                            : `Encrypted Voice Call • ${peerName}`
                    }),
                    _jsx("div", {
                      style: { fontSize: "11.5px", color: "var(--primary, #10b981)", fontWeight: 600 },
                      children:
                        callState === "connected"
                          ? `${fmtTime(callSeconds)} • ${isGroup ? `${participantCount}/${MAX_GROUP_CALL_PARTICIPANTS} Joined • ` : ""}DTLS-SRTP Encrypted`
                          : isGroup
                            ? `Group Voice Call (${participantCount}/${MAX_GROUP_CALL_PARTICIPANTS} Joined)`
                            : "1-to-1 WebRTC Voice Channel"
                    })
                  ]
                })
              ]
            }),
            _jsxs("div", {
              style: { display: "flex", alignItems: "center", gap: "8px" },
              children: [
                _jsx("button", {
                  type: "button",
                  className: "ghost sm",
                  onClick: () => onToggleFullScreen?.(true),
                  children: "⛶ Full Screen"
                }),
                callState === "incoming" &&
                  _jsx("button", {
                    type: "button",
                    className: "sm",
                    style: { background: "#10b981", color: "#04130d", fontWeight: 800 },
                    onClick: onAccept,
                    children: "🟢 Answer"
                  }),
                callState === "incoming" &&
                  _jsx("button", {
                    type: "button",
                    className: "danger sm",
                    onClick: onDecline,
                    children: "🔴 Hang Up"
                  }),
                callState === "connected" &&
                  _jsx("button", {
                    type: "button",
                    className: "ghost sm",
                    onClick: onToggleMute,
                    children: isMuted ? "🔇 Unmute" : "🎙️ Mute"
                  }),
                (callState === "calling" || callState === "connected") &&
                  _jsx("button", {
                    type: "button",
                    className: "danger sm",
                    onClick: () => onEnd("ended"),
                    children: "🔴 Hang Up"
                  })
              ]
            })
          ]
        })
    ]
  });
}
