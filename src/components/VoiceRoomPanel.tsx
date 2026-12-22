import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Monitor, MonitorOff, Video, VideoOff, X, AlertTriangle } from 'lucide-react';

interface VoiceRoomPanelProps {
  open: boolean;
  onClose: () => void;
}

export function VoiceRoomPanel({ open, onClose }: VoiceRoomPanelProps) {
  const [camActive, setCamActive] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [screenActive, setScreenActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);

  const stopAll = () => {
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCamActive(false);
    setScreenActive(false);
  };

  useEffect(() => {
    if (!open) stopAll();
    return () => stopAll();
  }, [open]);

  if (!open) return null;

  const hasWebRTC = typeof RTCPeerConnection !== 'undefined';
  const hasMediaDevices = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
  const hasScreenShare = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia);

  const startLocalPreview = async () => {
    setError(null);
    if (!hasMediaDevices) {
      setError('This browser environment does not expose camera/microphone access.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      mediaStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCamActive(true);
      setMicMuted(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Camera or microphone permission was denied.');
    }
  };

  const toggleMic = () => {
    const stream = mediaStreamRef.current;
    if (!stream) return;
    const nextMuted = !micMuted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMicMuted(nextMuted);
  };

  const toggleScreenShare = async () => {
    setError(null);
    if (screenActive) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStreamRef.current;
      }
      setScreenActive(false);
      return;
    }
    if (!hasScreenShare) {
      setError('Screen sharing is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenStreamRef.current = stream;
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        setScreenActive(false);
        if (videoRef.current) videoRef.current.srcObject = mediaStreamRef.current;
      });
      if (videoRef.current) videoRef.current.srcObject = stream;
      setScreenActive(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Screen sharing was cancelled or blocked.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Voice and video architecture"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white dark:border-[#2c3140] dark:bg-[#171920] overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#242834] flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Voice & Video (WebRTC Readiness)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Signaling server not configured — local device testing only
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopAll();
              onClose();
            }}
            aria-label="Close voice and video panel"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#252934]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/30 p-3.5 flex items-start gap-3">
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed text-amber-900 dark:text-amber-200">
              Peer-to-peer calling and group voice rooms are <span className="font-semibold">not active</span> yet because Firebase Firestore signaling (or a WebSocket signaling server) and TURN relays are not configured. No simulated calls are performed.
            </div>
          </div>

          <div className="relative aspect-video rounded-xl bg-slate-900 overflow-hidden border border-slate-200 dark:border-[#2c3140] flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-cover ${camActive || screenActive ? 'block' : 'hidden'}`}
            />
            {!camActive && !screenActive && (
              <div className="text-center px-6">
                <VideoOff className="h-8 w-8 text-slate-500 mx-auto mb-2" />
                <p className="text-sm text-slate-300 font-medium">Local preview is off</p>
                <p className="text-xs text-slate-500 mt-1">
                  Click below to verify your real camera, microphone, or screen share hardware.
                </p>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-900/50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2">
            {!camActive ? (
              <button
                type="button"
                onClick={startLocalPreview}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#4656e0] hover:bg-[#3947c7] dark:bg-[#5b6df6] dark:hover:bg-[#4b5be0] text-white text-xs font-semibold"
              >
                <Video className="h-4 w-4" />
                <span>Test Camera & Mic</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={toggleMic}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                    micMuted
                      ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                      : 'border-slate-200 bg-slate-100 text-slate-800 dark:border-[#2c3140] dark:bg-[#252934] dark:text-white'
                  }`}
                >
                  {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  <span>{micMuted ? 'Unmute Mic' : 'Mute Mic'}</span>
                </button>
                <button
                  type="button"
                  onClick={stopAll}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                >
                  <VideoOff className="h-4 w-4" />
                  <span>Stop Preview</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={toggleScreenShare}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-[#2c3140] dark:bg-[#252934] dark:text-slate-200 dark:hover:bg-[#2f3442] text-xs font-semibold"
            >
              {screenActive ? <MonitorOff className="h-4 w-4" /> : <Monitor className="h-4 w-4" />}
              <span>{screenActive ? 'Stop Screen Share' : 'Test Screen Share'}</span>
            </button>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-[#242834] grid grid-cols-3 gap-3 text-xs">
            <div>
              <div className="text-slate-500 dark:text-slate-400">RTCPeerConnection</div>
              <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                {hasWebRTC ? 'Supported' : 'Unavailable'}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">MediaDevices API</div>
              <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                {hasMediaDevices ? 'Supported' : 'Unavailable'}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">Signaling Backend</div>
              <div className="font-semibold text-amber-600 dark:text-amber-400 mt-0.5">
                Not configured
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
