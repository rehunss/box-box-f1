import React, { useCallback, useEffect, useState } from 'react';
import { TEAMS_2026, getTeamPalette } from '../../borrowed/vehicle/liveries2026.js';
import { getTeamDrivers } from '../sim/roster.js';
import { fetchPublicLobbies } from '../net/globalHubClient.js';
import {
  DARK_PANEL,
  HUD_FONT,
  INK,
  PANEL_BG,
  cardStyle,
  getSafeColorOnDark,
  unskewStyle,
} from './hudTheme.js';
import { useViewport } from './useViewport.js';
import { AdSlot } from './AdSlot.jsx';

export function MultiplayerLobby({
  lobbyState,
  localPeerId,
  initialRoomCode = '',
  playerName = 'Driver',
  teamId = 'ferrari',
  driverSlot = 1,
  compound = 'soft',
  error = null,
  hostLostRoomCode = '',
  createPublicLobby = true,
  onCreatePublicLobbyChange,
  quickMatching = false,
  quickMatchNotice = '',
  onDismissQuickMatchNotice,
  onQuickMatch,
  onRejoinLobby,
  onPlayerNameChange,
  onTeamChange,
  onDriverSlotChange,
  onCompoundChange,
  onCreateLobby,
  onJoinLobby,
  onToggleReady,
  onUpdateConfig,
  onStartRace,
  onLeaveLobby,
  onBackHome,
}) {
  const [joinCode, setJoinCode] = useState(initialRoomCode || '');
  const [copiedLabel, setCopiedLabel] = useState('');
  const [publicLobbies, setPublicLobbies] = useState([]);
  const [loadingLobbies, setLoadingLobbies] = useState(false);
  const [lobbiesLoadedOnce, setLobbiesLoadedOnce] = useState(false);
  const [lobbiesError, setLobbiesError] = useState(null);
  const vp = useViewport();

  const inRoom = Boolean(lobbyState?.roomCode);
  const players = Array.isArray(lobbyState?.players) ? lobbyState.players : [];
  const localPlayer = players.find((p) => p.peerId === localPeerId) ?? null;
  const isHost = Boolean(localPlayer?.isHost || (lobbyState && lobbyState.hostId === localPeerId));
  const cfg = lobbyState?.config ?? { totalLaps: 5, difficulty: 'pro', fillWithAi: true, physicsMode: 'arcade', isPublic: false };
  const isPublicRoom = Boolean(cfg.isPublic);
  const openRoomCount = publicLobbies.filter((r) => (r.playerCount ?? 0) < (r.maxPlayers ?? 8)).length;

  const refreshPublicLobbies = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoadingLobbies(true);
    try {
      const res = await fetchPublicLobbies({ track: 'silverstone' });
      if (res?.ok && Array.isArray(res.lobbies)) {
        setPublicLobbies(res.lobbies);
        setLobbiesError(null);
      } else {
        setLobbiesError(res?.error || 'Unable to reach public lobby directory.');
      }
    } catch {
      setLobbiesError('Offline — unable to reach public lobby directory.');
    } finally {
      setLoadingLobbies(false);
      setLobbiesLoadedOnce(true);
    }
  }, []);

  useEffect(() => {
    if (inRoom) return undefined;
    refreshPublicLobbies({ silent: false });
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      refreshPublicLobbies({ silent: true });
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [inRoom, refreshPublicLobbies]);
  const network = lobbyState?.network ?? {
    connectionState: 'connected',
    mode: 'p2p',
    hasTurnRelay: false,
    avgPingMs: 0,
  };
  const canNativeShare =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    (vp.isTouch || vp.isPortrait);

  const netPill = (() => {
    const base = network.connectionState === 'connecting'
      ? { bg: '#fbbf24', label: 'CONNECTING...' }
      : network.connectionState === 'reconnecting'
        ? { bg: '#f59e0b', label: 'RECONNECTING...' }
        : network.connectionState === 'timeout'
        ? { bg: '#ef4444', label: 'TIMED OUT' }
        : network.connectionState === 'host_lost'
          ? { bg: '#ef4444', label: 'HOST LOST' }
          : network.mode === 'ws_relay'
            ? { bg: '#22c55e', label: 'EDGE RELAY' }
            : network.hasTurnRelay
              ? { bg: '#22c55e', label: 'TURN RELAY READY' }
              : { bg: '#38bdf8', label: 'P2P DIRECT' };
    const rtt = Number.isFinite(network.avgPingMs) && network.avgPingMs > 0
      ? ` · ${Math.round(network.avgPingMs)}ms`
      : '';
    return { bg: base.bg, text: `${base.label}${rtt}` };
  })();

  const handleCopyInvite = async () => {
    if (!lobbyState?.roomCode || typeof window === 'undefined') return;
    const url = `${window.location.origin}${window.location.pathname}?lobby=${encodeURIComponent(lobbyState.roomCode)}`;
    if (canNativeShare) {
      try {
        await navigator.share({
          title: 'BOX BOX Multiplayer',
          text: `Join my BOX BOX F1 lobby: ${lobbyState.roomCode}`,
          url,
        });
        setCopiedLabel('SHARED!');
        window.setTimeout(() => setCopiedLabel(''), 1800);
        return;
      } catch {
        // Fallback to clipboard copy on cancellation/error
      }
    }
    navigator.clipboard?.writeText?.(url).catch(() => {});
    setCopiedLabel('COPIED!');
    window.setTimeout(() => setCopiedLabel(''), 1800);
  };

  return (
    <main
      data-testid="multiplayer-lobby"
      style={{
        width: '100vw',
        height: '100dvh',
        background: 'radial-gradient(circle at 50% 25%, #1d2b3f 0%, #0d131c 75%)',
        color: '#ffffff',
        fontFamily: HUD_FONT,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        boxSizing: 'border-box',
        padding: `calc(16px + env(safe-area-inset-top, 0px)) calc(18px + env(safe-area-inset-right, 0px)) calc(16px + env(safe-area-inset-bottom, 0px)) calc(18px + env(safe-area-inset-left, 0px))`,
      }}
    >
      {/* Top Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '12px' }}>
        <button
          type="button"
          onClick={() => (inRoom ? onLeaveLobby?.() : onBackHome?.())}
          style={{
            ...cardStyle,
            background: PANEL_BG,
            color: INK,
            padding: '8px 14px',
            fontFamily: 'inherit',
            fontSize: '12px',
            fontWeight: 900,
            cursor: 'pointer',
          }}
        >
          <span style={{ ...unskewStyle, display: 'inline-block' }}>← {inRoom ? 'LEAVE LOBBY' : 'HOME'}</span>
        </button>

        <div style={{ ...cardStyle, background: DARK_PANEL, padding: '8px 18px' }}>
          <div style={{ ...unskewStyle, textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '3px' }}>
            <div style={{ fontSize: '9px', fontWeight: 900, letterSpacing: '0.16em', color: '#38bdf8' }}>
              EDGE RELAY · HOST-AUTHORITATIVE
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              {inRoom && (
                <span
                  data-testid="lobby-network-pill"
                  style={{
                    background: netPill.bg,
                    color: INK,
                    border: `2px solid ${INK}`,
                    borderRadius: '4px',
                    padding: '2px 7px',
                    fontSize: '9px',
                    fontWeight: 900,
                    letterSpacing: '0.07em',
                    lineHeight: 1.2,
                  }}
                >
                  {netPill.text}
                </span>
              )}
              {inRoom && (
                <span
                  data-testid="lobby-visibility-pill"
                  style={{
                    background: isPublicRoom ? '#34d399' : '#334155',
                    color: isPublicRoom ? INK : '#f1f5f9',
                    border: `2px solid ${INK}`,
                    borderRadius: '4px',
                    padding: '2px 7px',
                    fontSize: '9px',
                    fontWeight: 900,
                    letterSpacing: '0.07em',
                    lineHeight: 1.2,
                  }}
                >
                  {isPublicRoom ? '🌐 PUBLIC' : '🔒 PRIVATE'}
                </span>
              )}
              <div style={{ fontSize: '18px', fontWeight: 900, letterSpacing: '0.06em' }}>
                {inRoom ? `ROOM ${lobbyState.roomCode}` : 'MULTIPLAYER LOBBY'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {inRoom && quickMatchNotice && (
        <div
          data-testid="quick-match-banner"
          style={{
            background: '#0c2d48',
            border: '2px solid #38bdf8',
            borderRadius: '8px',
            padding: '9px 12px',
            marginBottom: '10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 800, color: '#e0f2fe', lineHeight: 1.35 }}>
            ⚡ {quickMatchNotice}
          </div>
          {onDismissQuickMatchNotice && (
            <button
              type="button"
              aria-label="Dismiss Quick Match notice"
              onClick={() => onDismissQuickMatchNotice()}
              style={{
                minHeight: '28px',
                padding: '3px 9px',
                borderRadius: '5px',
                border: `2px solid ${INK}`,
                background: '#38bdf8',
                color: INK,
                fontFamily: 'inherit',
                fontSize: '10px',
                fontWeight: 900,
                cursor: 'pointer',
              }}
            >
              GOT IT
            </button>
          )}
        </div>
      )}

      {!inRoom && hostLostRoomCode && (
        <div
          data-testid="host-lost-banner"
          style={{
            background: '#451a03',
            border: `2.5px solid #fbbf24`,
            borderRadius: '8px',
            padding: '10px 14px',
            marginBottom: '12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 900, color: '#fef3c7', letterSpacing: '0.04em' }}>
            Host disconnected from room {hostLostRoomCode}.
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => onRejoinLobby?.(hostLostRoomCode)}
              style={{
                minHeight: '34px',
                padding: '5px 12px',
                borderRadius: '6px',
                border: `2px solid ${INK}`,
                background: '#38bdf8',
                color: INK,
                fontFamily: 'inherit',
                fontSize: '11px',
                fontWeight: 900,
                letterSpacing: '0.06em',
                cursor: 'pointer',
              }}
            >
              REJOIN {hostLostRoomCode}
            </button>
            <button
              type="button"
              onClick={() => onCreateLobby?.()}
              style={{
                minHeight: '34px',
                padding: '5px 12px',
                borderRadius: '6px',
                border: `2px solid ${INK}`,
                background: '#22c55e',
                color: INK,
                fontFamily: 'inherit',
                fontSize: '11px',
                fontWeight: 900,
                letterSpacing: '0.06em',
                cursor: 'pointer',
              }}
            >
              HOST NEW LOBBY
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          style={{
            background: '#7f1d1d',
            border: `2px solid #ef4444`,
            borderRadius: '7px',
            padding: '8px 12px',
            fontSize: '12px',
            fontWeight: 800,
            marginBottom: '10px',
          }}
        >
          {error}
        </div>
      )}

      {/* Main Content */}
      <div
        className="boxbox-scroll"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          display: 'grid',
          gridTemplateColumns: vp.isPortrait ? '1fr' : inRoom ? '1.15fr 0.85fr' : '1fr 1fr',
          gap: '16px',
          alignItems: 'start',
        }}
      >
        {!inRoom ? (
          <>
            {/* Top Hero Strip: 1-Click Quick Match */}
            <div
              data-testid="quick-match-card"
              style={{
                gridColumn: '1 / -1',
                background: 'linear-gradient(135deg, rgba(16, 30, 48, 0.96) 0%, rgba(18, 24, 33, 0.96) 100%)',
                border: `3px solid ${INK}`,
                boxShadow: `6px 6px 0 ${INK}`,
                borderRadius: '10px',
                padding: vp.isPortrait ? '14px' : '14px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0, flex: '1 1 220px' }}>
                <div style={{ fontSize: '16px', fontWeight: 900, letterSpacing: '0.1em', color: '#ffd22b' }}>
                  ⚡ QUICK MATCH
                </div>
                <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#e2e8f0', letterSpacing: '0.04em' }}>
                  {!lobbiesLoadedOnce && loadingLobbies
                    ? 'CHECKING LIVE LOBBIES...'
                    : openRoomCount > 0
                      ? `${openRoomCount} OPEN PUBLIC ${openRoomCount === 1 ? 'ROOM' : 'ROOMS'} READY`
                      : 'NO OPEN ROOMS YET — CLICK TO HOST A PUBLIC GRID'}
                </div>
              </div>
              <button
                type="button"
                data-testid="lobby-quick-match-btn"
                disabled={quickMatching}
                onClick={() => onQuickMatch?.(publicLobbies)}
                style={{
                  ...cardStyle,
                  background: quickMatching ? '#94a3b8' : '#ffd22b',
                  color: INK,
                  padding: '12px 22px',
                  minHeight: '44px',
                  fontFamily: 'inherit',
                  fontSize: '14.5px',
                  fontWeight: 900,
                  letterSpacing: '0.09em',
                  cursor: quickMatching ? 'wait' : 'pointer',
                  opacity: quickMatching ? 0.85 : 1,
                }}
              >
                <span style={{ ...unskewStyle, display: 'inline-block' }}>
                  {quickMatching ? 'MATCHING...' : '⚡ QUICK MATCH'}
                </span>
              </button>
            </div>

            {/* Live Open Public Rooms Browser */}
            <div
              data-testid="public-lobby-browser"
              style={{
                gridColumn: '1 / -1',
                background: 'rgba(18, 24, 33, 0.92)',
                border: `3px solid ${INK}`,
                boxShadow: `6px 6px 0 ${INK}`,
                borderRadius: '10px',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  background: '#0f141b',
                  borderBottom: `2.5px solid ${INK}`,
                  padding: '9px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  flexWrap: 'wrap',
                }}
              >
                <span style={{ fontSize: '11.5px', fontWeight: 900, letterSpacing: '0.12em', color: '#e2e8f0' }}>
                  OPEN PUBLIC ROOMS ({publicLobbies.length})
                </span>
                <button
                  type="button"
                  data-testid="public-lobby-refresh-btn"
                  disabled={loadingLobbies}
                  onClick={() => refreshPublicLobbies({ silent: false })}
                  style={{
                    minHeight: '30px',
                    padding: '4px 10px',
                    borderRadius: '5px',
                    border: `2px solid ${INK}`,
                    background: '#38bdf8',
                    color: INK,
                    fontFamily: 'inherit',
                    fontSize: '10px',
                    fontWeight: 900,
                    letterSpacing: '0.07em',
                    cursor: loadingLobbies ? 'wait' : 'pointer',
                    opacity: loadingLobbies ? 0.75 : 1,
                  }}
                >
                  {loadingLobbies ? 'REFRESHING...' : '↻ REFRESH'}
                </button>
              </div>

              <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {lobbiesError && (
                  <div
                    style={{
                      background: '#2b1c15',
                      border: '2px solid #f59e0b',
                      borderRadius: '6px',
                      padding: '8px 10px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      flexWrap: 'wrap',
                      fontSize: '11px',
                      fontWeight: 800,
                      color: '#fef3c7',
                    }}
                  >
                    <span>{lobbiesError}</span>
                    <button
                      type="button"
                      onClick={() => refreshPublicLobbies({ silent: false })}
                      style={{
                        minHeight: '28px',
                        padding: '3px 9px',
                        borderRadius: '4px',
                        border: `2px solid ${INK}`,
                        background: '#fbbf24',
                        color: INK,
                        fontFamily: 'inherit',
                        fontSize: '10px',
                        fontWeight: 900,
                        cursor: 'pointer',
                      }}
                    >
                      RETRY
                    </button>
                  </div>
                )}

                {!lobbiesLoadedOnce && loadingLobbies ? (
                  <div style={{ padding: '14px 8px', textAlign: 'center', fontSize: '12px', fontWeight: 800, color: '#9fb0c4' }}>
                    Scanning live Silverstone lobbies...
                  </div>
                ) : publicLobbies.length === 0 ? (
                  <div style={{ padding: '14px 8px', textAlign: 'center', fontSize: '12px', fontWeight: 800, color: '#cbd5e1', lineHeight: 1.4 }}>
                    No open public lobbies right now. Hit <strong style={{ color: '#ffd22b' }}>⚡ QUICK MATCH</strong> or create a <strong style={{ color: '#22c55e' }}>PUBLIC</strong> lobby below!
                  </div>
                ) : (
                  publicLobbies.map((room) => {
                    const tp = getTeamPalette(room.hostTeamId);
                    const count = Number.isFinite(room.playerCount) ? room.playerCount : 1;
                    const max = Number.isFinite(room.maxPlayers) ? room.maxPlayers : 8;
                    const isFull = count >= max;
                    const isRealistic = room.physicsMode === 'realistic';
                    const aiLabel = room.fillWithAi !== false
                      ? `${String(room.difficulty || 'pro').toUpperCase()} AI`
                      : 'HUMANS ONLY';
                    return (
                      <div
                        key={room.roomCode}
                        data-testid="public-lobby-row"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                          flexWrap: 'wrap',
                          padding: '9px 11px',
                          borderRadius: '7px',
                          background: '#1a2330',
                          border: `2px solid ${INK}`,
                          minWidth: 0,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: '1 1 200px', minWidth: 0 }}>
                          <span
                            style={{
                              width: '6px',
                              height: '36px',
                              borderRadius: '3px',
                              background: tp.primary,
                              border: `1.5px solid ${INK}`,
                              flexShrink: 0,
                            }}
                          />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span
                                style={{
                                  fontSize: '13.5px',
                                  fontWeight: 900,
                                  color: '#ffffff',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                  maxWidth: '100%',
                                }}
                              >
                                {room.hostName || 'Driver'}
                              </span>
                              <span
                                style={{
                                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                                  background: '#0f141b',
                                  color: '#ffd22b',
                                  border: '1.5px solid #334155',
                                  borderRadius: '4px',
                                  padding: '1px 7px',
                                  fontSize: '11px',
                                  fontWeight: 900,
                                  letterSpacing: '0.08em',
                                }}
                              >
                                {room.roomCode}
                              </span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap', marginTop: '4px' }}>
                              <span
                                style={{
                                  background: '#0f141b',
                                  color: '#cbd5e1',
                                  borderRadius: '4px',
                                  padding: '2px 6px',
                                  fontSize: '9.5px',
                                  fontWeight: 900,
                                  letterSpacing: '0.05em',
                                }}
                              >
                                SILVERSTONE
                              </span>
                              <span
                                style={{
                                  background: isRealistic ? '#f59e0b' : '#22c55e',
                                  color: INK,
                                  borderRadius: '4px',
                                  padding: '2px 6px',
                                  fontSize: '9.5px',
                                  fontWeight: 900,
                                  letterSpacing: '0.05em',
                                }}
                              >
                                {isRealistic ? 'REALISTIC SIM' : 'ARCADE'}
                              </span>
                              <span
                                style={{
                                  background: '#0f141b',
                                  color: '#e2e8f0',
                                  borderRadius: '4px',
                                  padding: '2px 6px',
                                  fontSize: '9.5px',
                                  fontWeight: 900,
                                }}
                              >
                                {room.totalLaps ?? 5}L
                              </span>
                              <span
                                style={{
                                  background: '#0f141b',
                                  color: '#9fb0c4',
                                  borderRadius: '4px',
                                  padding: '2px 6px',
                                  fontSize: '9.5px',
                                  fontWeight: 900,
                                }}
                              >
                                {aiLabel}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0, marginLeft: 'auto' }}>
                          <span
                            style={{
                              background: '#0f141b',
                              color: isFull ? '#f87171' : '#e2e8f0',
                              border: `1.5px solid ${INK}`,
                              borderRadius: '5px',
                              padding: '4px 8px',
                              fontSize: '11px',
                              fontWeight: 900,
                              letterSpacing: '0.05em',
                            }}
                          >
                            {count} / {max}
                          </span>
                          <button
                            type="button"
                            data-testid="public-lobby-join-btn"
                            disabled={isFull}
                            onClick={() => onJoinLobby?.(room.roomCode)}
                            style={{
                              minHeight: '38px',
                              minWidth: '74px',
                              padding: '6px 14px',
                              borderRadius: '6px',
                              border: `2px solid ${INK}`,
                              background: isFull ? '#475569' : '#22c55e',
                              color: isFull ? '#cbd5e1' : INK,
                              fontFamily: 'inherit',
                              fontSize: '12px',
                              fontWeight: 900,
                              letterSpacing: '0.08em',
                              cursor: isFull ? 'not-allowed' : 'pointer',
                            }}
                          >
                            {isFull ? 'FULL' : 'JOIN'}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Driver Identity + Host */}
            <div
              style={{
                background: 'rgba(18, 24, 33, 0.92)',
                border: `3px solid ${INK}`,
                boxShadow: `6px 6px 0 ${INK}`,
                borderRadius: '10px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <div style={{ fontSize: '14px', fontWeight: 900, letterSpacing: '0.1em', color: '#ffd22b' }}>
                HOST A GRAND PRIX
              </div>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '10.5px', fontWeight: 900, color: '#9fb0c4' }}>
                DRIVER NAME
                <input
                  type="text"
                  maxLength={18}
                  value={playerName}
                  onChange={(e) => onPlayerNameChange?.(e.target.value)}
                  style={{
                    minHeight: '38px',
                    padding: '6px 10px',
                    borderRadius: '6px',
                    border: `2px solid ${INK}`,
                    background: '#0f141b',
                    color: '#ffffff',
                    fontFamily: 'inherit',
                    fontSize: '14px',
                    fontWeight: 800,
                  }}
                />
              </label>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ fontSize: '10.5px', fontWeight: 900, color: '#9fb0c4' }}>
                  LOBBY VISIBILITY
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                  <button
                    type="button"
                    data-testid="lobby-visibility-public"
                    onClick={() => onCreatePublicLobbyChange?.(true)}
                    style={{
                      minHeight: '36px',
                      borderRadius: '6px',
                      border: `2px solid ${createPublicLobby ? '#22c55e' : INK}`,
                      background: createPublicLobby ? '#22c55e' : '#222c38',
                      color: createPublicLobby ? INK : '#e2e8f0',
                      fontFamily: 'inherit',
                      fontSize: '11px',
                      fontWeight: 900,
                      letterSpacing: '0.06em',
                      cursor: 'pointer',
                    }}
                  >
                    🌐 PUBLIC
                  </button>
                  <button
                    type="button"
                    data-testid="lobby-visibility-private"
                    onClick={() => onCreatePublicLobbyChange?.(false)}
                    style={{
                      minHeight: '36px',
                      borderRadius: '6px',
                      border: `2px solid ${!createPublicLobby ? '#38bdf8' : INK}`,
                      background: !createPublicLobby ? '#38bdf8' : '#222c38',
                      color: !createPublicLobby ? INK : '#e2e8f0',
                      fontFamily: 'inherit',
                      fontSize: '11px',
                      fontWeight: 900,
                      letterSpacing: '0.06em',
                      cursor: 'pointer',
                    }}
                  >
                    🔒 PRIVATE
                  </button>
                </div>
              </div>

              <div style={{ fontSize: '10px', color: '#cbd5e1', lineHeight: 1.35, fontWeight: 700 }}>
                Your browser hosts the 22-car Silverstone physics via the low-latency Edge Relay. Public rooms list in Quick Match; Private rooms join by code or invite link (up to 8 players).
              </div>

              <button
                type="button"
                data-testid="lobby-create-btn"
                onClick={() => onCreateLobby?.()}
                style={{
                  ...cardStyle,
                  background: '#22c55e',
                  color: INK,
                  padding: '12px 16px',
                  fontFamily: 'inherit',
                  fontSize: '14.5px',
                  fontWeight: 900,
                  letterSpacing: '0.08em',
                  cursor: 'pointer',
                }}
              >
                <span style={{ ...unskewStyle, display: 'inline-block' }}>CREATE LOBBY (HOST)</span>
              </button>
            </div>

            {/* Join by Code */}
            <div
              style={{
                background: 'rgba(18, 24, 33, 0.92)',
                border: `3px solid ${INK}`,
                boxShadow: `6px 6px 0 ${INK}`,
                borderRadius: '10px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <div style={{ fontSize: '14px', fontWeight: 900, letterSpacing: '0.1em', color: '#38bdf8' }}>
                JOIN BY ROOM CODE
              </div>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '10.5px', fontWeight: 900, color: '#9fb0c4' }}>
                ROOM CODE (e.g. BOX-7K2M)
                <input
                  type="text"
                  maxLength={10}
                  value={joinCode}
                  placeholder="BOX-XXXX"
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  style={{
                    minHeight: '40px',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: `2px solid ${INK}`,
                    background: '#0f141b',
                    color: '#ffd22b',
                    fontFamily: 'inherit',
                    fontSize: '18px',
                    fontWeight: 900,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                  }}
                />
              </label>

              <button
                type="button"
                data-testid="lobby-join-btn"
                onClick={() => onJoinLobby?.(joinCode)}
                style={{
                  ...cardStyle,
                  background: '#38bdf8',
                  color: INK,
                  padding: '12px 16px',
                  fontFamily: 'inherit',
                  fontSize: '14.5px',
                  fontWeight: 900,
                  letterSpacing: '0.08em',
                  cursor: 'pointer',
                }}
              >
                <span style={{ ...unskewStyle, display: 'inline-block' }}>JOIN LOBBY</span>
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Connected Drivers Roster */}
            <div
              style={{
                background: 'rgba(18, 24, 33, 0.92)',
                border: `3px solid ${INK}`,
                boxShadow: `6px 6px 0 ${INK}`,
                borderRadius: '10px',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  background: '#0f141b',
                  borderBottom: `2.5px solid ${INK}`,
                  padding: '9px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span style={{ fontSize: '11.5px', fontWeight: 900, letterSpacing: '0.12em' }}>
                  DRIVERS ({players.length} / 8)
                </span>
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  style={{
                    background: copiedLabel ? '#22c55e' : '#38bdf8',
                    color: INK,
                    border: `2px solid ${INK}`,
                    borderRadius: '5px',
                    padding: '4px 10px',
                    fontFamily: 'inherit',
                    fontSize: '10px',
                    fontWeight: 900,
                    cursor: 'pointer',
                  }}
                >
                  {copiedLabel || (canNativeShare ? 'SHARE INVITE' : 'COPY INVITE LINK')}
                </button>
              </div>
              <div style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {players.map((p) => {
                  const tp = getTeamPalette(p.teamId);
                  return (
                    <div
                      key={p.peerId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '9px',
                        padding: '8px 10px',
                        borderRadius: '6px',
                        background: p.peerId === localPeerId ? 'rgba(255,255,255,0.14)' : '#1e2734',
                        border: `2px solid ${p.peerId === localPeerId ? getSafeColorOnDark(tp.accent || '#ffd22b', DARK_PANEL) : INK}`,
                      }}
                    >
                      <span style={{ width: '6px', height: '28px', borderRadius: '3px', background: tp.primary, border: `1.5px solid ${INK}` }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '13px', fontWeight: 900 }}>
                          {p.isHost ? '👑 ' : ''}{p.name}
                        </div>
                        <div style={{ fontSize: '10px', fontWeight: 800, color: '#9fb0c4' }}>
                          {tp.shortName} · Car {p.driverSlot} · {String(p.compound || 'soft').toUpperCase()}
                        </div>
                      </div>
                      <span style={{ fontSize: '10px', fontWeight: 800, color: '#9fb0c4' }}>
                        {Number.isFinite(p.pingMs) ? `${Math.round(p.pingMs)}ms` : 'HOST'}
                      </span>
                      <span
                        style={{
                          padding: '2px 7px',
                          borderRadius: '4px',
                          background: p.ready || p.isHost ? '#22c55e' : '#475569',
                          color: p.ready || p.isHost ? INK : '#e2e8f0',
                          fontSize: '9.5px',
                          fontWeight: 900,
                        }}
                      >
                        {p.isHost ? 'HOST' : p.ready ? 'READY' : 'WAIT'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Loadout & Host Race Settings */}
            <div
              style={{
                background: 'rgba(18, 24, 33, 0.92)',
                border: `3px solid ${INK}`,
                boxShadow: `6px 6px 0 ${INK}`,
                borderRadius: '10px',
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '11px',
              }}
            >
              <div style={{ fontSize: '10.5px', fontWeight: 900, letterSpacing: '0.12em', color: '#9fb0c4' }}>
                YOUR ENTRY
              </div>
              <select
                value={teamId}
                onChange={(e) => onTeamChange?.(e.target.value)}
                style={{
                  minHeight: '38px',
                  borderRadius: '6px',
                  border: `2px solid ${INK}`,
                  background: '#0f141b',
                  color: '#ffffff',
                  fontFamily: 'inherit',
                  fontSize: '12.5px',
                  fontWeight: 900,
                  padding: '0 10px',
                }}
              >
                {TEAMS_2026.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.gridName || t.shortName}
                  </option>
                ))}
              </select>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                {getTeamDrivers(teamId).map((d) => (
                  <button
                    key={d.carSlot}
                    type="button"
                    onClick={() => onDriverSlotChange?.(d.carSlot)}
                    style={{
                      minHeight: '36px',
                      borderRadius: '6px',
                      border: `2px solid ${driverSlot === d.carSlot ? '#ffd22b' : INK}`,
                      background: driverSlot === d.carSlot ? '#ffd22b' : '#222c38',
                      color: driverSlot === d.carSlot ? INK : '#f1f5f9',
                      fontFamily: 'inherit',
                      fontSize: '10.5px',
                      fontWeight: 900,
                      cursor: 'pointer',
                    }}
                  >
                    #{d.number} {d.code}
                  </button>
                ))}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                {['soft', 'medium', 'hard'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onCompoundChange?.(c)}
                    style={{
                      minHeight: '34px',
                      borderRadius: '6px',
                      border: `2px solid ${compound === c ? '#ffffff' : INK}`,
                      background: c === 'soft' ? '#e12d39' : c === 'medium' ? '#f5c842' : '#f0f2f5',
                      color: c === 'soft' ? '#ffffff' : INK,
                      opacity: compound === c ? 1 : 0.45,
                      fontFamily: 'inherit',
                      fontSize: '10px',
                      fontWeight: 900,
                      cursor: 'pointer',
                    }}
                  >
                    {c.toUpperCase()}
                  </button>
                ))}
              </div>

              {isHost && (
                <>
                  <div style={{ height: '2px', background: 'rgba(255,255,255,0.12)', margin: '2px 0' }} />
                  <div style={{ fontSize: '10px', fontWeight: 900, letterSpacing: '0.12em', color: '#ffd22b' }}>
                    HOST RACE SETTINGS
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '5px' }}>
                    {[3, 5, 10].map((laps) => (
                      <button
                        key={laps}
                        type="button"
                        onClick={() => onUpdateConfig?.({ totalLaps: laps })}
                        style={{
                          minHeight: '32px',
                          borderRadius: '5px',
                          border: `2px solid ${cfg.totalLaps === laps ? '#38bdf8' : INK}`,
                          background: cfg.totalLaps === laps ? '#38bdf8' : '#222c38',
                          color: cfg.totalLaps === laps ? INK : '#e2e8f0',
                          fontFamily: 'inherit',
                          fontSize: '10px',
                          fontWeight: 900,
                          cursor: 'pointer',
                        }}
                      >
                        {laps} LAPS
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => onUpdateConfig?.({ physicsMode: 'arcade' })}
                      style={{
                        minHeight: '30px',
                        borderRadius: '5px',
                        border: `2px solid ${(cfg.physicsMode || 'arcade') === 'arcade' ? '#22c55e' : INK}`,
                        background: (cfg.physicsMode || 'arcade') === 'arcade' ? '#22c55e' : '#222c38',
                        color: (cfg.physicsMode || 'arcade') === 'arcade' ? INK : '#e2e8f0',
                        fontFamily: 'inherit',
                        fontSize: '9.5px',
                        fontWeight: 900,
                        cursor: 'pointer',
                      }}
                    >
                      ARCADE
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateConfig?.({ physicsMode: 'realistic' })}
                      style={{
                        minHeight: '30px',
                        borderRadius: '5px',
                        border: `2px solid ${cfg.physicsMode === 'realistic' ? '#f59e0b' : INK}`,
                        background: cfg.physicsMode === 'realistic' ? '#f59e0b' : '#222c38',
                        color: cfg.physicsMode === 'realistic' ? INK : '#e2e8f0',
                        fontFamily: 'inherit',
                        fontSize: '9.5px',
                        fontWeight: 900,
                        cursor: 'pointer',
                      }}
                    >
                      REALISTIC SIM
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => onUpdateConfig?.({ fillWithAi: !cfg.fillWithAi })}
                      style={{
                        minHeight: '32px',
                        borderRadius: '5px',
                        border: `2px solid ${cfg.fillWithAi ? '#22c55e' : INK}`,
                        background: cfg.fillWithAi ? '#22c55e' : '#222c38',
                        color: cfg.fillWithAi ? INK : '#e2e8f0',
                        fontFamily: 'inherit',
                        fontSize: '9.5px',
                        fontWeight: 900,
                        cursor: 'pointer',
                      }}
                    >
                      {cfg.fillWithAi ? 'AI FILL: 22 CARS' : 'HUMANS ONLY'}
                    </button>
                    <select
                      value={cfg.difficulty}
                      onChange={(e) => onUpdateConfig?.({ difficulty: e.target.value })}
                      style={{
                        minHeight: '32px',
                        borderRadius: '5px',
                        border: `2px solid ${INK}`,
                        background: '#222c38',
                        color: '#ffffff',
                        fontFamily: 'inherit',
                        fontSize: '10px',
                        fontWeight: 900,
                        padding: '0 6px',
                      }}
                    >
                      <option value="rookie">ROOKIE AI</option>
                      <option value="pro">PRO AI</option>
                      <option value="chaos">CHAOS AI</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    data-testid="lobby-host-public-toggle"
                    onClick={() => onUpdateConfig?.({ isPublic: !cfg.isPublic })}
                    style={{
                      minHeight: '34px',
                      borderRadius: '5px',
                      border: `2px solid ${cfg.isPublic ? '#22c55e' : INK}`,
                      background: cfg.isPublic ? '#22c55e' : '#222c38',
                      color: cfg.isPublic ? INK : '#e2e8f0',
                      fontFamily: 'inherit',
                      fontSize: '10px',
                      fontWeight: 900,
                      letterSpacing: '0.06em',
                      cursor: 'pointer',
                    }}
                  >
                    {cfg.isPublic ? '🌐 PUBLIC DIRECTORY: ON' : '🔒 PUBLIC DIRECTORY: OFF'}
                  </button>
                </>
              )}

              <div style={{ background: '#f59e0b', color: INK, border: `2px solid ${INK}`, borderRadius: '6px', padding: '5px 8px', fontSize: '9.5px', fontWeight: 900, textAlign: 'center' }}>
                MANDATORY 1 PIT STOP · OR +30s FIA PENALTY
              </div>

              {isHost ? (
                <button
                  type="button"
                  data-testid="lobby-start-race-btn"
                  onClick={() => onStartRace?.()}
                  style={{
                    ...cardStyle,
                    background: '#22c55e',
                    color: INK,
                    padding: '12px 14px',
                    fontFamily: 'inherit',
                    fontSize: '14.5px',
                    fontWeight: 900,
                    letterSpacing: '0.09em',
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ ...unskewStyle, display: 'inline-block' }}>START GRAND PRIX</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onToggleReady?.()}
                  style={{
                    ...cardStyle,
                    background: localPlayer?.ready ? '#f5c842' : '#22c55e',
                    color: INK,
                    padding: '12px 14px',
                    fontFamily: 'inherit',
                    fontSize: '14px',
                    fontWeight: 900,
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ ...unskewStyle, display: 'inline-block' }}>
                    {localPlayer?.ready ? 'CANCEL READY' : 'READY UP!'}
                  </span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: '8px' }}>
        <AdSlot slotId="lobby-banner" screen="lobby" compact={vp.isPortrait} />
      </div>
    </main>
  );
}

export default MultiplayerLobby;
