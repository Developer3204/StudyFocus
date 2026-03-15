import { useState, useEffect, useRef, useCallback } from 'react';
import { FaceLandmarker, FilesetResolver, NormalizedLandmark } from '@mediapipe/tasks-vision';

export type FocusState = 'idle' | 'focused' | 'distracted' | 'no-face';

export interface DistractionEvent {
  timestamp: string;
  reason: string;
}

// ─── Tuning Constants ────────────────────────────────────────────────────────

/** How long (ms) a blink can last before it's treated as "eyes closed / drowsy" */
const BLINK_MAX_DURATION_MS = 400;

/**
 * How long (ms) the gaze must stay off-screen before flagging distraction.
 * A short glance (e.g. reading a nearby note) won't trigger this.
 */
const GAZE_AWAY_THRESHOLD_MS = 2000;

/**
 * How long (ms) the face must be absent before flagging.
 * Prevents a single dropped frame from counting.
 */
const NO_FACE_THRESHOLD_MS = 1500;

/**
 * Iris deviation threshold — ratio of iris offset to eye width.
 * 0 = dead center, 1 = fully at corner. Values above this = looking away.
 * Tune between 0.15 (strict) and 0.30 (lenient).
 */
const GAZE_DEVIATION_THRESHOLD = 0.22;

/**
 * Blendshape score above which both eyes are considered closed (not just blinking).
 * Used only for drowsiness detection, after BLINK_MAX_DURATION_MS has passed.
 */
const EYES_CLOSED_SCORE = 0.55;

// ─── Landmark index constants (MediaPipe 478-point model) ────────────────────

// Iris centers
const LEFT_IRIS_CENTER  = 468;
const RIGHT_IRIS_CENTER = 473;

// Eye corners: inner (nose side) and outer (temple side)
const LEFT_EYE_INNER   = 133;  // right corner of left eye (nose side)
const LEFT_EYE_OUTER   = 33;   // left corner of left eye (temple side)
const RIGHT_EYE_INNER  = 362;  // left corner of right eye (nose side)
const RIGHT_EYE_OUTER  = 263;  // right corner of right eye (temple side)

// Eye top/bottom for vertical gaze
const LEFT_EYE_TOP     = 159;
const LEFT_EYE_BOTTOM  = 145;
const RIGHT_EYE_TOP    = 386;
const RIGHT_EYE_BOTTOM = 374;

// ─── Pure helpers ────────────────────────────────────────────────────────────

/**
 * Returns how far the iris is from the horizontal center of its eye socket,
 * normalised to eye width. Positive = looking right, Negative = looking left.
 */
function horizontalGazeRatio(
  iris: NormalizedLandmark,
  inner: NormalizedLandmark,
  outer: NormalizedLandmark
): number {
  const eyeWidth = Math.abs(outer.x - inner.x);
  if (eyeWidth < 1e-6) return 0;
  const center = (inner.x + outer.x) / 2;
  return (iris.x - center) / eyeWidth;
}

/**
 * Returns how far the iris is from the vertical center of its eye socket,
 * normalised to eye height. Positive = looking down, Negative = looking up.
 */
function verticalGazeRatio(
  iris: NormalizedLandmark,
  top: NormalizedLandmark,
  bottom: NormalizedLandmark
): number {
  const eyeHeight = Math.abs(bottom.y - top.y);
  if (eyeHeight < 1e-6) return 0;
  const center = (top.y + bottom.y) / 2;
  return (iris.y - center) / eyeHeight;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export const useFocusDetection = () => {
  const [isModelLoaded, setIsModelLoaded]       = useState(false);
  const [focusState, setFocusState]             = useState<FocusState>('idle');
  const [distractionReason, setDistractionReason] = useState<string | null>(null);
  const [sessionActive, setSessionActive]       = useState(false);

  const [focusedSeconds, setFocusedSeconds]     = useState(0);
  const [totalSeconds, setTotalSeconds]         = useState(0);
  const [distractionEvents, setDistractionEvents] = useState<DistractionEvent[]>([]);

  const faceLandmarkerRef = useRef<FaceLandmarker | null>(null);
  const lastStateRef      = useRef<FocusState>('idle');
  const timerRef          = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Timing refs (all in ms via Date.now()) ──
  const eyeClosedStartRef    = useRef<number | null>(null);
  const lookingAwayStartRef  = useRef<number | null>(null);
  const noFaceStartRef       = useRef<number | null>(null);

  // ── Model init ──────────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
        );
        const landmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
            delegate: 'GPU',
          },
          outputFaceBlendshapes: true,
          runningMode: 'VIDEO',
          numFaces: 1,
        });
        faceLandmarkerRef.current = landmarker;
        setIsModelLoaded(true);
      } catch (err) {
        console.error('FaceLandmarker init failed:', err);
      }
    })();
  }, []);

  // ── Session timer ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (sessionActive) {
      timerRef.current = setInterval(() => {
        setTotalSeconds(s => s + 1);
        if (lastStateRef.current === 'focused') setFocusedSeconds(s => s + 1);
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [sessionActive]);

  // ── Distraction logger ──────────────────────────────────────────────────────
  const logDistraction = useCallback((reason: string) => {
    const timestamp = new Date().toTimeString().split(' ')[0];
    setDistractionEvents(prev => [{ timestamp, reason }, ...prev].slice(0, 50));
  }, []);

  // ── Per-frame processing ────────────────────────────────────────────────────
  const processVideoFrame = useCallback(
    (video: HTMLVideoElement) => {
      if (!faceLandmarkerRef.current || !sessionActive) return null;

      const result = faceLandmarkerRef.current.detectForVideo(video, performance.now());
      const now    = Date.now();

      let nextState : FocusState  = 'focused';
      let nextReason: string | null = null;

      // ── PRIORITY 1: Face absent ────────────────────────────────────────────
      const hasFace = result.faceLandmarks && result.faceLandmarks.length > 0;

      if (!hasFace) {
        if (!noFaceStartRef.current) noFaceStartRef.current = now;
        const absentMs = now - noFaceStartRef.current;

        if (absentMs >= NO_FACE_THRESHOLD_MS) {
          nextState  = 'no-face';
          nextReason = 'No face detected';
        } else {
          // Grace period — keep last known state, don't reset other timers
          nextState  = lastStateRef.current === 'no-face' ? 'no-face' : lastStateRef.current;
          nextReason = distractionReason;
        }

        // Reset gaze/blink timers since we have no data
        lookingAwayStartRef.current = null;
        eyeClosedStartRef.current   = null;
      } else {
        // Face is present — reset the no-face timer
        noFaceStartRef.current = null;

        const landmarks  = result.faceLandmarks[0];
        const blendshapes = result.faceBlendshapes?.[0]?.categories ?? [];
        const getScore = (name: string) =>
          blendshapes.find(b => b.categoryName === name)?.score ?? 0;

        // ── PRIORITY 2: Gaze direction (iris landmarks) ──────────────────────
        //
        // We use the actual iris landmark positions instead of blendshape scores.
        // This gives us a stable ratio of how far the iris has drifted from the
        // center of the eye socket, both horizontally and vertically.
        //
        // We still read the blink blendshapes, but ONLY to mute gaze readings
        // when the eye is physically closing (iris position is unreliable then).

        const blinkL = getScore('eyeBlinkLeft');
        const blinkR = getScore('eyeBlinkRight');
        const avgBlink = (blinkL + blinkR) / 2;

        // Eyes physically closing — iris data is unreliable
        const eyesClosing = avgBlink > 0.35;

        if (!eyesClosing) {
          // Reset blink timer whenever eyes are clearly open
          eyeClosedStartRef.current = null;

          const lm = landmarks;

          // Guard: model must output iris landmarks (indices 468-477)
          if (lm.length > RIGHT_IRIS_CENTER) {
            const leftIris  = lm[LEFT_IRIS_CENTER];
            const rightIris = lm[RIGHT_IRIS_CENTER];

            // Horizontal deviation (averaged across both eyes)
            const hLeft  = horizontalGazeRatio(leftIris,  lm[LEFT_EYE_INNER],  lm[LEFT_EYE_OUTER]);
            const hRight = horizontalGazeRatio(rightIris, lm[RIGHT_EYE_INNER], lm[RIGHT_EYE_OUTER]);
            const hDev   = (Math.abs(hLeft) + Math.abs(hRight)) / 2;

            // Vertical deviation (averaged across both eyes)
            const vLeft  = verticalGazeRatio(leftIris,  lm[LEFT_EYE_TOP],  lm[LEFT_EYE_BOTTOM]);
            const vRight = verticalGazeRatio(rightIris, lm[RIGHT_EYE_TOP], lm[RIGHT_EYE_BOTTOM]);
            const vDev   = (Math.abs(vLeft) + Math.abs(vRight)) / 2;

            const isLookingAway = hDev > GAZE_DEVIATION_THRESHOLD || vDev > GAZE_DEVIATION_THRESHOLD;

            if (isLookingAway) {
              if (!lookingAwayStartRef.current) lookingAwayStartRef.current = now;
              const awayMs = now - lookingAwayStartRef.current;
              if (awayMs >= GAZE_AWAY_THRESHOLD_MS) {
                nextState  = 'distracted';
                nextReason = 'Looking away from screen';
              }
            } else {
              // Back on screen — reset timer
              lookingAwayStartRef.current = null;
            }
          }
        } else {
          // ── PRIORITY 3: Eyes closed / drowsy ────────────────────────────────
          //
          // We only start the "eyes closed" timer when the blink score is high
          // AND the eyes have been closing for longer than a natural blink.
          // This means a quick blink (< BLINK_MAX_DURATION_MS) will NEVER
          // trigger distraction — the timer resets as soon as the eye reopens.

          const isFullyClosed = avgBlink > EYES_CLOSED_SCORE;

          if (isFullyClosed) {
            if (!eyeClosedStartRef.current) eyeClosedStartRef.current = now;
            const closedMs = now - eyeClosedStartRef.current;

            if (closedMs >= BLINK_MAX_DURATION_MS) {
              nextState  = 'distracted';
              nextReason = 'Eyes closed / Drowsy';
            }
            // Under the threshold → still "focused", just mid-blink
          } else {
            // Partially closing (e.g. squinting) — reset, not distracted
            eyeClosedStartRef.current = null;
          }

          // While eyes are closing/closed, pause the gaze-away timer
          // so blinking doesn't eat into the gaze grace period.
          lookingAwayStartRef.current = null;
        }
      }

      // ── State transition ─────────────────────────────────────────────────────
      if (nextState !== lastStateRef.current) {
        if (nextState === 'distracted' || nextState === 'no-face') {
          logDistraction(nextReason ?? 'Distracted');
        }
        lastStateRef.current = nextState;
        setFocusState(nextState);
        setDistractionReason(nextReason);
      }

      return result;
    },
    [sessionActive, logDistraction, distractionReason]
  );

  // ── Session controls ─────────────────────────────────────────────────────────
  const startSession = useCallback(() => {
    setSessionActive(true);
    setFocusedSeconds(0);
    setTotalSeconds(0);
    setDistractionEvents([]);
    lastStateRef.current       = 'idle';
    noFaceStartRef.current     = null;
    eyeClosedStartRef.current  = null;
    lookingAwayStartRef.current = null;
  }, []);

  const pauseSession  = useCallback(() => setSessionActive(false), []);
  const resumeSession = useCallback(() => setSessionActive(true),  []);
  const endSession    = useCallback(() => {
    setSessionActive(false);
    setFocusState('idle');
    lastStateRef.current = 'idle';
  }, []);

  return {
    isModelLoaded,
    focusState,
    distractionReason,
    sessionActive,
    focusedSeconds,
    totalSeconds,
    distractionEvents,
    startSession,
    pauseSession,
    resumeSession,
    endSession,
    processVideoFrame,
  };
};
