/**
 * Silent Key — 1-to-1 Encrypted WebRTC Voice Call Engine (v13.0.0)
 * Uses browser-native RTCPeerConnection (DTLS-SRTP encrypted audio) + Firestore Signaling (calls/{conversationId}).
 * Video calls remain marked "Coming Soon" for a future update.
 */
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, useRef, useCallback } from "react";
import { doc, onSnapshot, setDoc, updateDoc, serverTimestamp, arrayUnion } from "firebase/firestore";
import { db } from "../firebase.js?v=13.0.0";
import { toMillis } from "./time.js?v=13.0.0";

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
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(isIncoming ? 523.25 : 440, now);
    if (isIncoming) {
      osc.frequency.setValueAtTime(659.25, now + 0.18);
    }
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.45);
  } catch {}
}

export function useVoiceCall({ conversationId, myUid, myName, otherUid, otherName, isGroup, onToast }) {
  const [callState, setCallState] = useState("idle"); // "idle" | "calling" | "incoming" | "connected"
  const [incomingCallerName, setIncomingCallerName] = useState("");
  const [isMuted, setIsMuted] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);

  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const processedCandidatesRef = useRef(new Set());
  const callTimerRef = useRef(null);
  const ringIntervalRef = useRef(null);
  const ringTimeoutRef = useRef(null);

  const cleanupCallResources = useCallback(() => {
    if (callTimerRef.current) {
      clearInterval(callTimerRef.current);
      callTimerRef.current = null;
    }
    if (ringIntervalRef.current) {
      clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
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
    if (remoteAudioRef.current) {
      try { remoteAudioRef.current.srcObject = null; } catch {}
    }
    processedCandidatesRef.current.clear();
    setIsMuted(false);
    setCallSeconds(0);
    setCallState("idle");
  }, []);

  useEffect(() => {
    return () => {
      cleanupCallResources();
    };
  }, [conversationId, cleanupCallResources]);

  const startCallDurationTimer = useCallback(() => {
    if (callTimerRef.current) clearInterval(callTimerRef.current);
    const startedAt = Date.now();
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
      if (remoteStream && remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remoteStream;
        remoteAudioRef.current.play().catch(() => {});
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        if (ringIntervalRef.current) {
          clearInterval(ringIntervalRef.current);
          ringIntervalRef.current = null;
        }
        if (ringTimeoutRef.current) {
          clearTimeout(ringTimeoutRef.current);
          ringTimeoutRef.current = null;
        }
        setCallState("connected");
        startCallDurationTimer();
      } else if (["disconnected", "failed", "closed"].includes(pc.connectionState)) {
        cleanupCallResources();
      }
    };

    pcRef.current = pc;
    return pc;
  }, [conversationId, cleanupCallResources, startCallDurationTimer]);

  // Listen to calls/{conversationId} for incoming calls, answers, and ICE candidates
  useEffect(() => {
    if (!conversationId || !myUid || isGroup) return undefined;
    const callDocRef = doc(db, "calls", conversationId);

    const unsub = onSnapshot(callDocRef, async (snap) => {
      if (!snap.exists()) {
        if (callState !== "idle") cleanupCallResources();
        return;
      }
      const data = snap.data() || {};
      const updatedMs = toMillis(data.updatedAt || data.createdAt) || Date.now();
      const isFresh = Date.now() - updatedMs < 60000;

      // 1. Incoming ringing call for callee
      if (data.status === "ringing" && data.callerId && data.callerId !== myUid && isFresh) {
        if (callState === "idle") {
          setIncomingCallerName(data.callerName || otherName || "Contact");
          setCallState("incoming");
          playSynthesizedRingTone(true);
          if (ringIntervalRef.current) clearInterval(ringIntervalRef.current);
          ringIntervalRef.current = setInterval(() => playSynthesizedRingTone(true), 2600);
        }
        return;
      }

      // 2. Caller receives answer from callee
      if (data.status === "connected" && data.callerId === myUid && data.answer && pcRef.current) {
        if (!pcRef.current.currentRemoteDescription) {
          try {
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.answer));
            setCallState("connected");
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
      if (data.status === "ended" || data.status === "declined") {
        if (callState !== "idle") {
          if (data.status === "declined" && data.callerId === myUid) {
            onToast?.({ type: "info", message: "📞 Voice call was declined." });
          }
          cleanupCallResources();
        }
      }
    }, () => {});

    return () => unsub();
  }, [conversationId, myUid, isGroup, callState, otherName, cleanupCallResources, startCallDurationTimer, onToast]);

  // Start an outgoing 1-to-1 voice call
  const startVoiceCall = async () => {
    if (isGroup) {
      onToast?.({ type: "info", message: "1-to-1 Voice Calls are only available in private chats." });
      return;
    }
    if (!conversationId || !myUid || !otherUid) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false
      });
      localStreamRef.current = stream;
      setCallState("calling");

      const pc = createPeerConnection("caller");
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: false });
      await pc.setLocalDescription(offer);

      await setDoc(doc(db, "calls", conversationId), {
        conversationId,
        callerId: myUid,
        callerName: myName || "Silent Key User",
        calleeId: otherUid,
        status: "ringing",
        offer: { type: offer.type, sdp: offer.sdp },
        answer: null,
        callerCandidates: [],
        calleeCandidates: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      playSynthesizedRingTone(false);
      ringIntervalRef.current = setInterval(() => playSynthesizedRingTone(false), 3000);
      ringTimeoutRef.current = setTimeout(() => {
        endVoiceCall("unanswered");
      }, 35000);
    } catch {
      cleanupCallResources();
      onToast?.({ type: "error", message: "Microphone permission is required for Voice Calls." });
    }
  };

  // Accept an incoming 1-to-1 voice call
  const acceptVoiceCall = async () => {
    if (!conversationId || !myUid) return;
    try {
      if (ringIntervalRef.current) {
        clearInterval(ringIntervalRef.current);
        ringIntervalRef.current = null;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false
      });
      localStreamRef.current = stream;

      const callDocRef = doc(db, "calls", conversationId);
      const pc = createPeerConnection("callee");
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      const { getDoc } = await import("firebase/firestore");
      const snap = await getDoc(callDocRef);
      const data = snap.data();
      if (!data?.offer) {
        cleanupCallResources();
        return;
      }

      await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      // Add any existing caller ICE candidates
      for (const cand of data.callerCandidates || []) {
        if (cand?.candidate && !processedCandidatesRef.current.has(cand.candidate)) {
          processedCandidatesRef.current.add(cand.candidate);
          try {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          } catch {}
        }
      }

      await updateDoc(callDocRef, {
        status: "connected",
        answer: { type: answer.type, sdp: answer.sdp },
        updatedAt: serverTimestamp()
      });

      setCallState("connected");
      startCallDurationTimer();
    } catch {
      cleanupCallResources();
      onToast?.({ type: "error", message: "Could not connect voice call. Check microphone permissions." });
    }
  };

  const declineVoiceCall = async () => {
    try {
      await updateDoc(doc(db, "calls", conversationId), {
        status: "declined",
        updatedAt: serverTimestamp()
      });
    } catch {}
    cleanupCallResources();
  };

  const endVoiceCall = async (reason = "ended") => {
    try {
      await updateDoc(doc(db, "calls", conversationId), {
        status: "ended",
        updatedAt: serverTimestamp()
      });
    } catch {}
    if (reason === "unanswered") {
      onToast?.({ type: "info", message: "📞 No answer." });
    }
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

  return {
    callState,
    incomingCallerName,
    isMuted,
    callSeconds,
    remoteAudioRef,
    startVoiceCall,
    acceptVoiceCall,
    declineVoiceCall,
    endVoiceCall,
    toggleMute
  };
}

export function VoiceCallBanner({
  callState,
  peerName,
  incomingCallerName,
  isMuted,
  callSeconds,
  remoteAudioRef,
  onAccept,
  onDecline,
  onEnd,
  onToggleMute
}) {
  const fmtTime = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  return _jsxs("div", {
    children: [
      _jsx("audio", { ref: remoteAudioRef, autoPlay: true, playsInline: true, style: { display: "none" } }),
      callState !== "idle" &&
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
                  children: callState === "connected" ? "🔒📞" : "📲"
                }),
                _jsxs("div", {
                  children: [
                    _jsx("div", {
                      style: { fontWeight: 700, fontSize: "13.5px", color: "var(--text, #fff)" },
                      children:
                        callState === "incoming"
                          ? `Incoming Voice Call from ${incomingCallerName || peerName}`
                          : callState === "calling"
                            ? `Calling ${peerName}… (Ringing)`
                            : `Encrypted Voice Call • ${peerName}`
                    }),
                    _jsx("div", {
                      style: { fontSize: "11.5px", color: "var(--primary, #10b981)", fontWeight: 600 },
                      children:
                        callState === "connected"
                          ? `${fmtTime(callSeconds)} • DTLS-SRTP End-to-End Encrypted`
                          : "1-to-1 WebRTC Voice Channel"
                    })
                  ]
                })
              ]
            }),
            _jsxs("div", {
              style: { display: "flex", alignItems: "center", gap: "8px" },
              children: [
                callState === "incoming" &&
                  _jsx("button", {
                    type: "button",
                    className: "sm",
                    style: { background: "#10b981", color: "#04130d", fontWeight: 800 },
                    onClick: onAccept,
                    children: "🟢 Accept"
                  }),
                callState === "incoming" &&
                  _jsx("button", {
                    type: "button",
                    className: "danger sm",
                    onClick: onDecline,
                    children: "🔴 Decline"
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
                    children: "🔴 End Call"
                  })
              ]
            })
          ]
        })
    ]
  });
}
