import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

interface Options {
  kind: 'demo' | 'video';
  sourceKey: string;
  demoDuration: number;
  videoRef: RefObject<HTMLVideoElement | null>;
  /** times of questions that must stop playback */
  getStops: () => number[];
  onStop: (t: number) => void;
  onEnded: () => void;
}

/**
 * Unified media clock: drives either a real <video> element or the built-in
 * animated demo lesson (virtual timeline). Handles auto-pause on question stops.
 */
export function usePlayer(o: Options) {
  const { kind, sourceKey, demoDuration, videoRef } = o;
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(kind === 'demo' ? demoDuration : 0);
  const [rate, setRateS] = useState(1);
  const [volume, setVolumeS] = useState(1);
  const [muted, setMutedS] = useState(false);
  const [buffering, setBuffering] = useState(false);

  const timeRef = useRef(0);
  const playingRef = useRef(false);
  const rateRef = useRef(1);
  const volRef = useRef({ volume: 1, muted: false });
  const durRef = useRef(kind === 'demo' ? demoDuration : 0);
  const cb = useRef(o);
  cb.current = o;

  const setPlay = useCallback((v: boolean) => {
    playingRef.current = v;
    setPlaying(v);
  }, []);

  // reset on source change
  useEffect(() => {
    timeRef.current = 0;
    setTime(0);
    setPlay(false);
    setBuffering(false);
    const d = kind === 'demo' ? demoDuration : 0;
    durRef.current = d;
    setDuration(d);
  }, [kind, sourceKey, demoDuration, setPlay]);

  // native video events
  useEffect(() => {
    if (kind !== 'video') return;
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = rateRef.current;
    v.volume = volRef.current.volume;
    v.muted = volRef.current.muted;
    const onMeta = () => {
      if (isFinite(v.duration) && v.duration > 0) {
        durRef.current = v.duration;
        setDuration(v.duration);
      }
    };
    const onPlay = () => setPlay(true);
    const onPause = () => setPlay(false);
    const onEnd = () => {
      setPlay(false);
      cb.current.onEnded();
    };
    const onWait = () => setBuffering(true);
    const onPlaying = () => {
      setBuffering(false);
      setPlay(true);
    };
    const onCanPlay = () => setBuffering(false);
    v.addEventListener('loadedmetadata', onMeta);
    v.addEventListener('durationchange', onMeta);
    v.addEventListener('play', onPlay);
    v.addEventListener('pause', onPause);
    v.addEventListener('ended', onEnd);
    v.addEventListener('waiting', onWait);
    v.addEventListener('playing', onPlaying);
    v.addEventListener('canplay', onCanPlay);
    onMeta();
    return () => {
      v.removeEventListener('loadedmetadata', onMeta);
      v.removeEventListener('durationchange', onMeta);
      v.removeEventListener('play', onPlay);
      v.removeEventListener('pause', onPause);
      v.removeEventListener('ended', onEnd);
      v.removeEventListener('waiting', onWait);
      v.removeEventListener('playing', onPlaying);
      v.removeEventListener('canplay', onCanPlay);
    };
  }, [kind, sourceKey, videoRef, setPlay]);

  // animation-frame clock
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let pushed = -1;
    const loop = (now: number) => {
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      const prev = timeRef.current;
      let next = prev;
      const v = videoRef.current;
      if (kind === 'demo') {
        if (playingRef.current) next = prev + dt * rateRef.current;
      } else if (v) {
        next = v.currentTime;
      }
      if (playingRef.current && next > prev) {
        let hit = Infinity;
        for (const s of cb.current.getStops()) if (s > prev + 1e-3 && s <= next && s < hit) hit = s;
        if (hit !== Infinity) {
          setPlay(false);
          if (kind === 'video' && v) {
            v.pause();
            v.currentTime = hit;
          }
          timeRef.current = hit;
          pushed = hit;
          setTime(hit);
          cb.current.onStop(hit);
          raf = requestAnimationFrame(loop);
          return;
        }
      }
      if (kind === 'demo' && next >= durRef.current) {
        next = durRef.current;
        if (playingRef.current) {
          setPlay(false);
          timeRef.current = next;
          pushed = next;
          setTime(next);
          cb.current.onEnded();
        }
      }
      timeRef.current = next;
      if (Math.abs(next - pushed) > 0.033 || (next !== pushed && !playingRef.current)) {
        pushed = next;
        setTime(next);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [kind, sourceKey, videoRef, setPlay]);

  const play = useCallback(() => {
    if (kind === 'demo') {
      if (timeRef.current >= durRef.current - 0.05) {
        timeRef.current = 0;
        setTime(0);
      }
      setPlay(true);
    } else {
      const v = videoRef.current;
      if (!v) return;
      const p = v.play();
      if (p && typeof p.catch === 'function') p.catch(() => setPlay(false));
    }
  }, [kind, videoRef, setPlay]);

  const pause = useCallback(() => {
    setPlay(false);
    if (kind === 'video') videoRef.current?.pause();
  }, [kind, videoRef, setPlay]);

  const seek = useCallback(
    (t: number) => {
      const d = durRef.current > 0 ? durRef.current : Number.MAX_SAFE_INTEGER;
      const nt = Math.max(0, Math.min(d, t));
      timeRef.current = nt;
      setTime(nt);
      if (kind === 'video' && videoRef.current) {
        try {
          videoRef.current.currentTime = nt;
        } catch {
          /* jsdom / not ready yet — the clock keeps the requested time */
        }
      }
    },
    [kind, videoRef],
  );

  const setRate = useCallback(
    (r: number) => {
      rateRef.current = r;
      setRateS(r);
      if (videoRef.current) videoRef.current.playbackRate = r;
    },
    [videoRef],
  );

  const setVolume = useCallback(
    (vol: number) => {
      volRef.current.volume = vol;
      setVolumeS(vol);
      if (videoRef.current) videoRef.current.volume = vol;
    },
    [videoRef],
  );

  const setMuted = useCallback(
    (m: boolean) => {
      volRef.current.muted = m;
      setMutedS(m);
      if (videoRef.current) videoRef.current.muted = m;
    },
    [videoRef],
  );

  return {
    time, playing, duration, rate, volume, muted, buffering,
    timeRef, playingRef,
    play, pause, seek, setRate, setVolume, setMuted,
  };
}

export type PlayerApi = ReturnType<typeof usePlayer>;
