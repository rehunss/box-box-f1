import React from 'react';
import { getTutorialPrompt } from '../sim/tutorial.js';
import { DARK_PANEL, INK, cardStyle, unskewStyle } from './hudTheme.js';

export function TutorialOverlay({
  tutorialState,
  inputSource = 'keyboard',
  isCompact = false,
  onSkipStage,
  onNextStage,
  onGraduate,
}) {
  if (!tutorialState) return null;

  const isAllComplete = Boolean(tutorialState.completed);
  const prompt = isAllComplete ? null : getTutorialPrompt(tutorialState, inputSource);
  const stageNum = prompt?.step ?? Math.min(6, (tutorialState.stageIndex ?? 0) + 1);
  const totalStages = prompt?.totalSteps ?? 6;
  const stageProgress = Math.max(0, Math.min(1, prompt?.progress ?? tutorialState.progress ?? 0));

  return (
    <div
      data-testid="tutorial-overlay"
      style={{
        position: 'fixed',
        top: isCompact ? '64px' : '16px',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 38,
        width: isCompact ? 'min(92vw, 360px)' : '420px',
        pointerEvents: 'auto',
      }}
    >
      <div
        style={{
          ...cardStyle,
          background: DARK_PANEL,
          color: '#ffffff',
          overflow: 'hidden',
          boxShadow: `5px 5px 0 ${INK}`,
        }}
      >
        <div
          style={{
            background: isAllComplete ? '#22c55e' : '#38bdf8',
            color: INK,
            borderBottom: `2.5px solid ${INK}`,
            padding: '5px 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          <span style={{ ...unskewStyle, fontSize: '10px', fontWeight: 900, letterSpacing: '0.14em' }}>
            SILVERSTONE DRIVING SCHOOL
          </span>
          <span style={{ ...unskewStyle, fontSize: '10px', fontWeight: 900, letterSpacing: '0.08em' }}>
            {isAllComplete ? 'GRADUATED!' : `STEP ${stageNum} / ${totalStages}`}
          </span>
        </div>

        <div style={{ ...unskewStyle, padding: '10px 14px 11px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {/* Progress Segmented Bar */}
          <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
            {Array.from({ length: totalStages }, (_, idx) => {
              const completed = isAllComplete || idx < (stageNum - 1);
              const current = !isAllComplete && idx === stageNum - 1;
              return (
                <div
                  key={idx}
                  style={{
                    flex: 1,
                    height: '7px',
                    borderRadius: '3px',
                    border: `1.5px solid ${INK}`,
                    background: completed ? '#22c55e' : '#26303d',
                    overflow: 'hidden',
                  }}
                >
                  {current && (
                    <div
                      style={{
                        width: `${Math.round(Math.max(12, stageProgress * 100))}%`,
                        height: '100%',
                        background: '#ffd22b',
                        transition: 'width 120ms linear',
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>

          <div>
            <div style={{ fontSize: '15px', fontWeight: 900, letterSpacing: '0.05em', color: '#ffd22b', lineHeight: 1.1 }}>
              {isAllComplete ? 'YOU ARE RACE READY!' : prompt?.title || 'DRIVING SCHOOL'}
            </div>
            <div style={{ marginTop: '3px', fontSize: '12px', fontWeight: 700, color: '#f8fafc', lineHeight: 1.28 }}>
              {isAllComplete
                ? 'All 6 Silverstone drills cleared. Time to take on the 22-car grid!'
                : prompt?.goal}
            </div>
            {!isAllComplete && prompt?.hint && (
              <div
                style={{
                  marginTop: '4px',
                  fontSize: '10.5px',
                  fontWeight: 800,
                  color: '#38bdf8',
                  lineHeight: 1.25,
                }}
              >
                {prompt.hint}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '7px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            {isAllComplete ? (
              <button
                type="button"
                data-testid="tutorial-graduate-btn"
                onClick={() => onGraduate && onGraduate()}
                style={{
                  background: '#22c55e',
                  color: INK,
                  border: `2px solid ${INK}`,
                  borderRadius: '5px',
                  padding: '6px 14px',
                  fontFamily: 'inherit',
                  fontSize: '11.5px',
                  fontWeight: 900,
                  letterSpacing: '0.08em',
                  cursor: 'pointer',
                }}
              >
                GRADUATE TO GARAGE →
              </button>
            ) : (
              <>
                <button
                  type="button"
                  data-testid="tutorial-skip-btn"
                  onClick={() => onSkipStage && onSkipStage()}
                  style={{
                    background: '#243040',
                    color: '#cbd5e1',
                    border: `2px solid ${INK}`,
                    borderRadius: '5px',
                    padding: '5px 10px',
                    fontFamily: 'inherit',
                    fontSize: '10.5px',
                    fontWeight: 900,
                    letterSpacing: '0.07em',
                    cursor: 'pointer',
                  }}
                >
                  SKIP STEP
                </button>
                <button
                  type="button"
                  data-testid="tutorial-next-btn"
                  onClick={() => onNextStage && onNextStage()}
                  style={{
                    background: '#22c55e',
                    color: INK,
                    border: `2px solid ${INK}`,
                    borderRadius: '5px',
                    padding: '5px 12px',
                    fontFamily: 'inherit',
                    fontSize: '11px',
                    fontWeight: 900,
                    letterSpacing: '0.08em',
                    cursor: 'pointer',
                  }}
                >
                  NEXT →
                </button>
                <button
                  type="button"
                  onClick={() => onGraduate && onGraduate()}
                  style={{
                    background: 'transparent',
                    color: '#9fb0c4',
                    border: '1.5px solid rgba(255,255,255,0.2)',
                    borderRadius: '5px',
                    padding: '5px 9px',
                    fontFamily: 'inherit',
                    fontSize: '10px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  EXIT
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default TutorialOverlay;
