
import { useCallback, useEffect, useRef, useState } from "react";
import "D:/Desktop/tic-tac-toe/client/src/VoiceChat.css";

const RTC_CONFIGURATION = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" }
  ]
};

function VoiceChat({ socket, game, playerId }) {
  const [micEnabled, setMicEnabled] = useState(false);
  const [remoteConnected, setRemoteConnected] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState("Microphone is off");
  const [voiceError, setVoiceError] = useState("");

  const localStreamRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const remoteAudioRef = useRef(null);

  const makingOfferRef = useRef(false);
  const ignoreOfferRef = useRef(false);
  const isSettingRemoteAnswerPendingRef = useRef(false);

  const roomCode = game?.roomCode;
  const mySymbol = game?.yourSymbol;
  const polite = mySymbol === "O";

  const opponent = game?.players?.find(
    player => player && player.symbol !== mySymbol
  );

  const opponentConnected = Boolean(opponent?.connected);

  const sendSignal = useCallback((type, payload = null) => {
    if (!socket?.connected || !roomCode) return;

    socket.emit("voice-signal", {
      roomCode,
      playerId,
      type,
      payload
    });
  }, [socket, roomCode, playerId]);

  const closePeerConnection = useCallback(() => {
    const pc = peerConnectionRef.current;

    if (pc) {
      pc.ontrack = null;
      pc.onicecandidate = null;
      pc.onconnectionstatechange = null;
      pc.onnegotiationneeded = null;
      pc.close();

      peerConnectionRef.current = null;
    }

    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }

    makingOfferRef.current = false;
    ignoreOfferRef.current = false;
    isSettingRemoteAnswerPendingRef.current = false;

    setRemoteConnected(false);
  }, []);

  const createPeerConnection = useCallback(() => {
    if (peerConnectionRef.current) {
      return peerConnectionRef.current;
    }

    const pc = new RTCPeerConnection(RTC_CONFIGURATION);

    peerConnectionRef.current = pc;

    pc.ontrack = event => {
      const stream = event.streams?.[0];

      if (stream && remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = stream;

        remoteAudioRef.current.play().catch(error => {
          console.warn("Audio playback requires interaction:", error);
          setVoiceStatus("Tap the page to enable audio playback");
        });
      }

      setRemoteConnected(true);
      setVoiceStatus("Voice connected");
    };

    pc.onicecandidate = event => {
      if (event.candidate) {
        sendSignal("candidate", event.candidate.toJSON());
      }
    };

    pc.onconnectionstatechange = () => {
      console.log("Voice connection:", pc.connectionState);

      if (pc.connectionState === "connected") {
        setRemoteConnected(true);
        setVoiceStatus("Voice connected");
        setVoiceError("");
      }

      if (pc.connectionState === "failed") {
        setRemoteConnected(false);
        setVoiceStatus("Connection failed");
        setVoiceError(
          "Voice connection failed. Your network may require a TURN server."
        );
      }

      if (pc.connectionState === "disconnected") {
        setRemoteConnected(false);
        setVoiceStatus("Voice connection interrupted");
      }

      if (pc.connectionState === "closed") {
        setRemoteConnected(false);
      }
    };

    pc.onnegotiationneeded = async () => {
      try {
        makingOfferRef.current = true;

        await pc.setLocalDescription();

        sendSignal(pc.localDescription.type, {
          type: pc.localDescription.type,
          sdp: pc.localDescription.sdp
        });
      } catch (error) {
        console.error("Negotiation error:", error);
        setVoiceError("Unable to establish voice connection.");
      } finally {
        makingOfferRef.current = false;
      }
    };

    return pc;
  }, [sendSignal]);

  // ADD LOCAL MICROPHONE TRACKS
  const addMicrophoneTracks = useCallback(() => {
    const stream = localStreamRef.current;

    if (!stream || !opponentConnected) return;

    const pc = createPeerConnection();

    stream.getAudioTracks().forEach(track => {
      const alreadyAdded = pc
        .getSenders()
        .some(sender => sender.track === track);

      if (!alreadyAdded) {
        pc.addTrack(track, stream);
      }
    });
  }, [opponentConnected, createPeerConnection]);

  // TURN MICROPHONE ON
  const enableMicrophone = async () => {
    try {
      setVoiceError("");
      setVoiceStatus("Requesting microphone permission...");

      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          "Microphone access requires HTTPS or localhost."
        );
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        },
        video: false
      });

      localStreamRef.current = stream;

      stream.getAudioTracks().forEach(track => {
        track.enabled = true;
      });

      setMicEnabled(true);

      if (opponentConnected) {
        setVoiceStatus("Connecting to opponent...");
      } else {
        setVoiceStatus("Microphone on. Waiting for opponent...");
      }
    } catch (error) {
      console.error("Microphone error:", error);

      setMicEnabled(false);
      setVoiceStatus("Microphone is off");

      if (error.name === "NotAllowedError") {
        setVoiceError(
          "Microphone permission denied. Allow microphone access in your browser."
        );
      } else if (error.name === "NotFoundError") {
        setVoiceError("No microphone was found on this device.");
      } else {
        setVoiceError(
          error.message || "Unable to access your microphone."
        );
      }
    }
  };

  // TURN MICROPHONE OFF
  const disableMicrophone = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach(track => {
        track.enabled = false;
      });
    }

    setMicEnabled(false);

    setVoiceStatus(
      remoteConnected
        ? "Connected — microphone muted"
        : "Microphone is off"
    );
  };

  // TOGGLE MICROPHONE
  const toggleMicrophone = async () => {
    if (micEnabled) {
      disableMicrophone();
    } else {
      await enableMicrophone();
    }
  };

  // START NEGOTIATION WHEN BOTH PLAYERS ARE AVAILABLE
  useEffect(() => {
    if (!micEnabled || !opponentConnected) return;

    addMicrophoneTracks();
  }, [micEnabled, opponentConnected, addMicrophoneTracks]);

  // HANDLE INCOMING WEBRTC SIGNALS
  useEffect(() => {
    if (!socket || !roomCode) return;

    const handleVoiceSignal = async signal => {
      try {
        if (!signal) return;

        if (signal.type === "hangup") {
          closePeerConnection();
          setVoiceStatus("Opponent ended voice chat.");
          return;
        }

        const pc = createPeerConnection();

        if (signal.type === "candidate") {
          if (signal.payload) {
            try {
              await pc.addIceCandidate(signal.payload);
            } catch (error) {
              if (!ignoreOfferRef.current) {
                throw error;
              }
            }
          }

          return;
        }

        if (
          signal.type !== "offer" &&
          signal.type !== "answer"
        ) {
          return;
        }

        const description = signal.payload;

        if (!description?.type || !description?.sdp) return;

        const readyForOffer =
          !makingOfferRef.current &&
          (
            pc.signalingState === "stable" ||
            isSettingRemoteAnswerPendingRef.current
          );

        const offerCollision =
          description.type === "offer" && !readyForOffer;

        ignoreOfferRef.current = !polite && offerCollision;

        if (ignoreOfferRef.current) {
          console.log("Ignoring colliding offer.");
          return;
        }

        if (offerCollision && polite) {
          await pc.setLocalDescription({
            type: "rollback"
          });
        }

        isSettingRemoteAnswerPendingRef.current =
          description.type === "answer";

        await pc.setRemoteDescription(description);

        isSettingRemoteAnswerPendingRef.current = false;

        if (description.type === "offer") {
          await pc.setLocalDescription();

          sendSignal("answer", {
            type: pc.localDescription.type,
            sdp: pc.localDescription.sdp
          });
        }

        setVoiceStatus("Connecting to opponent...");
      } catch (error) {
        console.error("Incoming voice signal error:", error);

        isSettingRemoteAnswerPendingRef.current = false;

        setVoiceError("Unable to connect voice chat.");
      }
    };

    const handlePeerLeft = () => {
      closePeerConnection();
      setVoiceStatus("Opponent left the game.");
    };

    socket.on("voice-signal", handleVoiceSignal);
    socket.on("voice-peer-left", handlePeerLeft);

    return () => {
      socket.off("voice-signal", handleVoiceSignal);
      socket.off("voice-peer-left", handlePeerLeft);
    };
  }, [
    socket,
    roomCode,
    createPeerConnection,
    sendSignal,
    closePeerConnection,
    polite
  ]);

  // HANDLE OPPONENT DISCONNECT
  useEffect(() => {
    if (!opponentConnected) {
      closePeerConnection();

      setVoiceStatus(
        "Waiting for opponent..."
      );
    }
  }, [opponentConnected, closePeerConnection]);

  // CLEANUP WHEN COMPONENT UNMOUNTS
  useEffect(() => {
    return () => {
      if (socket?.connected && roomCode) {
        socket.emit("voice-signal", {
          roomCode,
          playerId,
          type: "hangup",
          payload: null
        });
      }

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => {
          track.stop();
        });

        localStreamRef.current = null;
      }

      closePeerConnection();
    };
  }, [socket, roomCode, playerId, closePeerConnection]);

  return (
    <div className="voice-chat-card">
      <div className="voice-chat-heading">
        <div className="voice-chat-icon">
          🎤
        </div>

        <div className="voice-chat-title">
          <h3>Voice Chat</h3>
          <p>{voiceStatus}</p>
        </div>

        <span
          className={`voice-indicator ${
            remoteConnected ? "voice-active" : ""
          }`}
        />
      </div>

      <button
        type="button"
        className={`mic-toggle-btn ${
          micEnabled ? "mic-on" : "mic-off"
        }`}
        onClick={toggleMicrophone}
      >
        {micEnabled
          ? "🎙️ Microphone ON — Click to Mute"
          : "🎤 Turn Microphone ON"}
      </button>

      <div className="voice-chat-status">
        <span>
          {opponentConnected
            ? "Opponent online"
            : "Waiting for opponent"}
        </span>

        <span>
          {remoteConnected
            ? "Audio connected"
            : "Audio not connected"}
        </span>
      </div>

      {voiceError && (
        <div className="voice-error" role="alert">
          {voiceError}
        </div>
      )}

      <audio
        ref={remoteAudioRef}
        autoPlay
        playsInline
      />
    </div>
  );
}

export default VoiceChat;
