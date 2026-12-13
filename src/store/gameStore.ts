import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

const STORAGE_KEY = "mafia-game-store";

const normalizePlayersOrder = (players: any[]) =>
  [...players]
    .sort((a: any, b: any) => {
      const aOrder = Number.isFinite(Number(a?.tableOrder))
        ? Number(a.tableOrder)
        : Number.MAX_SAFE_INTEGER;
      const bOrder = Number.isFinite(Number(b?.tableOrder))
        ? Number(b.tableOrder)
        : Number.MAX_SAFE_INTEGER;

      if (aOrder !== bOrder) {
        return aOrder - bOrder;
      }

      const aId = Number.isFinite(Number(a?.id))
        ? Number(a.id)
        : Number.MAX_SAFE_INTEGER;
      const bId = Number.isFinite(Number(b?.id))
        ? Number(b.id)
        : Number.MAX_SAFE_INTEGER;

      return aId - bId;
    })
    .map((player: any, index: number) => ({
      ...player,
      tableOrder: index + 1,
    }));

type NightTargetRecord = {
  round: number;
  playerIds: number[];
  previous?: NightTargetRecord;
};

const addNightTargetRecord = (
  records: Record<string, NightTargetRecord> | undefined,
  action: string,
  playerIds: number[],
  round: number,
) => {
  const existing = records?.[action];
  // Re-recording within the same night must keep the earlier night as "previous"
  const previous = existing?.round === round ? existing.previous : existing;
  return { ...records, [action]: { round, playerIds, previous } };
};

const undoNightTargetRecord = (
  records: Record<string, NightTargetRecord> | undefined,
  action: string,
) => {
  const { [action]: removed, ...rest } = records ?? {};
  return removed?.previous ? { ...rest, [action]: removed.previous } : rest;
};

export type phaseNames =
  | "lobby"
  | "night"
  | "day"
  | "discussion"
  | "voting"
  | "gameOver"
  | "night acquaintance"
  | "day acquaintance";

export const useGameStore = create(
  persist(
    (set: any) => ({
      // STATE
      phase: "lobby",
      players: [], // Array of player objects
      raisedForVotingPlayers: [],
      votingEntries: null,
      votingTie: null,
      votingResult: null,
      playersCount: 0, // Total number of players
      speechTimer: 60, // Timer for speech phase
      defenseTimer: 30, // Timer for voting self-defense
      dayTimerSecondsLeft: 60,
      isDayTimerRunning: false,
      defenseTimerSecondsLeft: 30,
      isDefenseTimerRunning: false,
      finalWordTimer: 60, // Timer for the final word of an eliminated player
      finalWordTimerSecondsLeft: 60,
      blockedDonRestriction: "both", // What a Thief-blocked Don cannot do: "kill" | "check" | "both"
      gameMode: "classic", // "classic" (mafia can miss) | "free-talk"
      setGameMode: (value: string) =>
        set((state: any) => ({
          gameMode: value,
          // Classic preset: Don, 2 Mafia, Sheriff (Citizens fill the rest)
          selectedGameRoles:
            value === "classic"
              ? {
                  ...state.selectedGameRoles,
                  Don: 1,
                  Mafia: 2,
                  Sheriff: 1,
                  Doctor: 0,
                  Journalist: 0,
                  Thief: 0,
                  Maniac: 0,
                }
              : state.selectedGameRoles,
        })),
      setBlockedDonRestriction: (value: string) =>
        set({ blockedDonRestriction: value }),
      isFinalWordTimerRunning: false,
      round: 1, // Current round number
      lastNightTargets: {},
      selectedGameRoles: {
        Don: 1,
        Mafia: 2,
        Sheriff: 1,
        Doctor: 0,
        Journalist: 0,
        Thief: 0,
        Maniac: 0,
        Citizen: 7,
      },
      roleLimits: {
        Don: { min: 1, max: 1 },
        Mafia: { min: 1, max: 3 },
        Sheriff: { min: 1, max: 1 },
        Doctor: { min: 1, max: 1 },
        Journalist: { min: 1, max: 1 },
        Thief: { min: 1, max: 1 },
        Maniac: { min: 1, max: 1 },
        Citizen: { min: 1, max: 15 },
      },

      // ACTIONS

      setPhase: (phaseName: phaseNames) => set({ phase: phaseName }),

      setRound: (roundNumber: number) => set({ round: roundNumber }),

      setSpeechTimer: (seconds: number) =>
        set({ speechTimer: Math.max(10, seconds) }),

      setDefenseTimer: (seconds: number) =>
        set({ defenseTimer: Math.max(5, seconds) }),

      setFinalWordTimer: (seconds: number) =>
        set({ finalWordTimer: Math.max(5, seconds) }),

      setFinalWordTimerSecondsLeft: (seconds: number) =>
        set({ finalWordTimerSecondsLeft: Math.max(0, seconds) }),

      setFinalWordTimerRunning: (running: boolean) =>
        set({ isFinalWordTimerRunning: running }),

      resetFinalWordTimer: () =>
        set((state: any) => ({
          finalWordTimerSecondsLeft: state.finalWordTimer,
          isFinalWordTimerRunning: false,
        })),

      setDayTimerSecondsLeft: (seconds: number) =>
        set({ dayTimerSecondsLeft: Math.max(0, seconds) }),

      setDayTimerRunning: (running: boolean) =>
        set({ isDayTimerRunning: running }),

      resetDayTimer: () =>
        set((state: any) => ({
          dayTimerSecondsLeft: state.speechTimer,
          isDayTimerRunning: false,
        })),

      setDefenseTimerSecondsLeft: (seconds: number) =>
        set({ defenseTimerSecondsLeft: Math.max(0, seconds) }),

      setDefenseTimerRunning: (running: boolean) =>
        set({ isDefenseTimerRunning: running }),

      resetDefenseTimer: () =>
        set((state: any) => ({
          defenseTimerSecondsLeft: state.defenseTimer,
          isDefenseTimerRunning: false,
        })),

      setPlayers: (playersArray: any[]) =>
        set({
          players: normalizePlayersOrder(
            playersArray.map((player: any) => ({
              ...player,
              pendingMafiaKill: player.pendingMafiaKill ?? false,
              pendingManiacKill: player.pendingManiacKill ?? false,
              pendingThiefBlock: player.pendingThiefBlock ?? false,
            })),
          ),
        }),

      addPlayer: (nickname: string, tableOrder: number) =>
        set((state: any) => {
          const normalizedPlayers = normalizePlayersOrder(state.players);
          const nextPlayerId =
            normalizedPlayers.reduce(
              (maxId: number, player: any) =>
                Math.max(maxId, Number(player.id) || 0),
              0,
            ) + 1;

          return {
            players: [
              ...normalizedPlayers,
              {
                nickname: nickname,
                tableOrder:
                  Number.isFinite(Number(tableOrder)) && Number(tableOrder) > 0
                    ? Number(tableOrder)
                    : normalizedPlayers.length + 1,
                role: "Citizen",
                id: nextPlayerId,
                isAlive: true,
                fouls: 0,
                isVoted: false,
                votesReceived: 0,
                raisedForVoting: false,
                pendingMafiaKill: false,
                pendingManiacKill: false,
                pendingThiefBlock: false,
              },
            ].map((player: any, index: number) => ({
              ...player,
              tableOrder: index + 1,
            })),
          };
        }),

      updatePlayer: (playerId: number, updates: Record<string, any>) =>
        set((state: any) => ({
          players: state.players.map((player: any) =>
            player.id === playerId ? { ...player, ...updates } : player,
          ),
        })),

      removePlayer: (playerId: number) =>
        set((state: any) => {
          const remainingPlayers = state.players
            .filter((player: any) => player.id !== playerId)
            .sort((a: any, b: any) => a.tableOrder - b.tableOrder)
            .map((player: any, index: number) => ({
              ...player,
              tableOrder: index + 1,
            }));

          return {
            players: remainingPlayers,
          };
        }),

      reorderPlayers: (orderedPlayerIds: number[]) =>
        set((state: any) => {
          const playerMap = new Map(
            state.players.map((player: any) => [player.id, player]),
          );

          const reorderedPlayers = orderedPlayerIds.map((playerId, index) => {
            const player = playerMap.get(playerId);
            if (!player) {
              return null;
            }

            return {
              ...player,
              tableOrder: index + 1,
            };
          });

          const remainingPlayers = state.players.filter(
            (player: any) => !orderedPlayerIds.includes(player.id),
          );

          const normalizedRemainingPlayers = remainingPlayers.map(
            (player: any, index: number) => ({
              ...player,
              tableOrder: reorderedPlayers.length + index + 1,
            }),
          );

          const finalizedPlayers = [
            ...reorderedPlayers.filter(Boolean),
            ...normalizedRemainingPlayers,
          ];

          return {
            players: finalizedPlayers,
          };
        }),

      changeRole: (playerId: number, role: string) =>
        set((state: any) => ({
          players: state.players.map((player: any) =>
            player.id === playerId
              ? {
                  ...player,
                  role: role,
                }
              : player,
          ),
        })),

      addFoul: (playerId: number) =>
        set((state: any) => {
          const updatedPlayers = state.players.map((player: any) => {
            if (player.id !== playerId) {
              return player;
            }

            const nextFouls = (player.fouls ?? 0) + 1;

            if (nextFouls >= 4) {
              return {
                ...player,
                fouls: nextFouls,
                isAlive: false,
                raisedForVoting: false,
                pendingMafiaKill: false,
                pendingManiacKill: false,
                pendingThiefBlock: false,
              };
            }

            return {
              ...player,
              fouls: nextFouls,
            };
          });

          return {
            players: normalizePlayersOrder(updatedPlayers),
            raisedForVotingPlayers: state.raisedForVotingPlayers.filter(
              (raisedPlayer: any) => {
                const current = updatedPlayers.find(
                  (p: any) => p.id === raisedPlayer.id,
                );
                return Boolean(current?.isAlive && current?.raisedForVoting);
              },
            ),
          };
        }),

      submitReceivedVotes: (playerId: number, votesReceived: number) =>
        set((state: any) => {
          const alivePlayersCount = state.players.filter(
            (player: any) => player.isAlive,
          ).length;
          const orderedCandidates = state.raisedForVotingPlayers;

          if (
            orderedCandidates.length === 0 ||
            !orderedCandidates.some((player: any) => player.id === playerId)
          ) {
            return { votingEntries: null };
          }

          const previousEntries = state.votingEntries ?? {};
          let remainingVotes = alivePlayersCount;
          const currentEntries = orderedCandidates.reduce(
            (entries: Record<number, number>, player: any) => {
              if (
                !Object.prototype.hasOwnProperty.call(
                  previousEntries,
                  player.id,
                )
              ) {
                return entries;
              }

              const value = Number(previousEntries[player.id]);
              if (!Number.isInteger(value) || value < 0) {
                return entries;
              }

              entries[player.id] = Math.min(value, remainingVotes);
              remainingVotes -= entries[player.id];
              return entries;
            },
            {} as Record<number, number>,
          );
          const numericVotes = Number(votesReceived);
          if (!Number.isInteger(numericVotes) || numericVotes < 0) {
            return {};
          }
          const otherVotes = Object.entries(currentEntries).reduce(
            (sum: number, [entryId, value]: [string, unknown]) =>
              Number(entryId) === playerId ? sum : sum + Number(value),
            0,
          );
          const nextEntries: Record<number, number> = {
            ...currentEntries,
            [playerId]: Math.min(
              numericVotes,
              Math.max(0, alivePlayersCount - otherVotes),
            ),
          };

          const totalCandidates = orderedCandidates.length;
          const entriesCount = Object.keys(nextEntries).length;

          const finalize = (entries: Record<number, number>) => {
            const finalEntries = orderedCandidates.reduce(
              (normalized: Record<number, number>, player: any) => {
                normalized[player.id] = entries[player.id] ?? 0;
                return normalized;
              },
              {} as Record<number, number>,
            );
            const maxVotes = Math.max(
              ...(Object.values(finalEntries) as number[]),
            );
            const topPlayers =
              maxVotes > 0
                ? orderedCandidates.filter(
                    (player: any) => finalEntries[player.id] === maxVotes,
                  )
                : [];

            const eliminatedPlayer =
              topPlayers.length === 1 ? topPlayers[0] : null;

            const updatedPlayers = state.players.map((player: any) => {
              if (
                !orderedCandidates.some(
                  (candidate: any) => candidate.id === player.id,
                )
              ) {
                return player;
              }

              const finalVotes = finalEntries[player.id] ?? 0;
              return {
                ...player,
                votesReceived: finalVotes,
                raisedForVoting: false,
                isVoted: eliminatedPlayer?.id === player.id,
                isAlive:
                  eliminatedPlayer?.id === player.id ? false : player.isAlive,
              };
            });

            const remainingPlayersCount = updatedPlayers.filter(
              (player: any) => player.isAlive,
            ).length;

            const normalizedPlayers = normalizePlayersOrder(updatedPlayers);

            return {
              players: normalizedPlayers,
              raisedForVotingPlayers: [],
              votingEntries: null,
              votingTie: null,
              votingResult: {
                eliminated: Boolean(eliminatedPlayer),
                eliminatedIds: eliminatedPlayer ? [eliminatedPlayer.id] : [],
                playerId: eliminatedPlayer?.id ?? null,
                nickname: eliminatedPlayer?.nickname ?? "",
                votesReceived: eliminatedPlayer
                  ? finalEntries[eliminatedPlayer.id]
                  : maxVotes,
                alivePlayersCount: remainingPlayersCount,
                finalEntries,
              },
            };
          };

          // If not all entries yet, check for early finish conditions
          if (entriesCount < totalCandidates) {
            // compute sums
            const sumSoFar = Object.values(nextEntries).reduce(
              (s: number, v: number) => s + v,
              0,
            );
            const remainingVotes = Math.max(0, alivePlayersCount - sumSoFar);
            const currentVotes = nextEntries[playerId] ?? 0;

            // If current has majority
            if (currentVotes > alivePlayersCount / 2) {
              return finalize(nextEntries);
            }

            // If current is guaranteed top (others cannot catch up even if remaining votes go to them)
            const others = orderedCandidates.filter(
              (p: any) => p.id !== playerId,
            );
            const guaranteed = others.every((p: any) => {
              const otherVotes = nextEntries[p.id] ?? 0;
              const maxOtherPossible = otherVotes + remainingVotes;
              return currentVotes > maxOtherPossible;
            });

            if (guaranteed) {
              return finalize(nextEntries);
            }

            // otherwise store the partial entries and continue
            return { votingEntries: nextEntries };
          }

          const finalEntries = orderedCandidates.reduce(
            (entries: Record<number, number>, player: any) => {
              entries[player.id] = nextEntries[player.id] ?? 0;
              return entries;
            },
            {} as Record<number, number>,
          );

          const maxVotes = Math.max(
            ...(Object.values(finalEntries) as number[]),
          );
          const topPlayers =
            maxVotes > 0
              ? orderedCandidates.filter(
                  (player: any) => finalEntries[player.id] === maxVotes,
                )
              : [];

          if (topPlayers.length === 1) {
            return finalize(finalEntries);
          }

          if (topPlayers.length === 0) {
            return finalize(finalEntries);
          }

          // tie detected
          const tiedIds = topPlayers.map((p: any) => p.id);

          if (
            state.votingTie &&
            Array.isArray(state.votingTie.ids) &&
            state.votingTie.attempts >= 1
          ) {
            return {
              players: normalizePlayersOrder(
                state.players.map((player: any) => ({
                  ...player,
                  raisedForVoting: false,
                })),
              ),
              raisedForVotingPlayers: [],
              votingEntries: null,
              votingTie: null,
              votingResult: {
                type: "tieResolution",
                eliminated: false,
                eliminatedIds: tiedIds,
                playerId: null,
                nickname: "",
                votesReceived: maxVotes,
                alivePlayersCount,
                finalEntries,
                tiedIds,
              },
            };
          }

          // Start a revote among tied players
          const tiedPlayers = orderedCandidates.filter((p: any) =>
            tiedIds.includes(p.id),
          );
          return {
            players: state.players.map((p: any) => ({
              ...p,
              raisedForVoting: tiedIds.includes(p.id),
            })),
            raisedForVotingPlayers: tiedPlayers,
            votingEntries: null,
            votingTie: {
              ids: tiedIds,
              attempts: (state.votingTie?.attempts ?? 0) + 1,
            },
          };
        }),

      finalizeVotingEntries: (entries: Record<number, number>) =>
        set((state: any) => {
          const alivePlayersCount = state.players.filter(
            (player: any) => player.isAlive,
          ).length;

          const orderedCandidates = state.raisedForVotingPlayers;
          if (orderedCandidates.length === 0) {
            return { votingEntries: null };
          }

          const normalizedEntries = orderedCandidates.reduce(
            (acc: Record<number, number>, player: any) => {
              const rawValue = entries?.[player.id] ?? 0;
              const numericValue = Number(rawValue);
              acc[player.id] =
                Number.isInteger(numericValue) && numericValue >= 0
                  ? numericValue
                  : 0;
              return acc;
            },
            {} as Record<number, number>,
          );

          const submittedSum = (
            Object.values(normalizedEntries) as number[]
          ).reduce((sum: number, value: number) => sum + value, 0);
          if (submittedSum > alivePlayersCount) {
            return {};
          }
          const finalEntries = normalizedEntries;

          const maxVotes = Math.max(
            ...(Object.values(finalEntries) as number[]),
          );
          const topPlayers =
            maxVotes > 0
              ? orderedCandidates.filter(
                  (player: any) => finalEntries[player.id] === maxVotes,
                )
              : [];

          const finalize = (eliminatedPlayer: any | null) => {
            const updatedPlayers = state.players.map((player: any) => {
              if (
                !orderedCandidates.some(
                  (candidate: any) => candidate.id === player.id,
                )
              ) {
                return player;
              }

              const finalVotes = finalEntries[player.id] ?? 0;
              return {
                ...player,
                votesReceived: finalVotes,
                raisedForVoting: false,
                isVoted: eliminatedPlayer?.id === player.id,
                isAlive:
                  eliminatedPlayer?.id === player.id ? false : player.isAlive,
              };
            });

            const remainingPlayersCount = updatedPlayers.filter(
              (player: any) => player.isAlive,
            ).length;

            const normalizedPlayers = normalizePlayersOrder(updatedPlayers);

            return {
              players: normalizedPlayers,
              raisedForVotingPlayers: [],
              votingEntries: null,
              votingTie: null,
              votingResult: {
                eliminated: Boolean(eliminatedPlayer),
                eliminatedIds: eliminatedPlayer ? [eliminatedPlayer.id] : [],
                playerId: eliminatedPlayer?.id ?? null,
                nickname: eliminatedPlayer?.nickname ?? "",
                votesReceived: eliminatedPlayer
                  ? finalEntries[eliminatedPlayer.id]
                  : maxVotes,
                alivePlayersCount: remainingPlayersCount,
                finalEntries,
              },
            };
          };

          if (topPlayers.length === 1) {
            return finalize(topPlayers[0]);
          }

          if (topPlayers.length === 0) {
            return finalize(null);
          }

          const tiedIds = topPlayers.map((player: any) => player.id);

          if (
            state.votingTie &&
            Array.isArray(state.votingTie.ids) &&
            state.votingTie.attempts >= 1
          ) {
            return {
              players: normalizePlayersOrder(
                state.players.map((player: any) => ({
                  ...player,
                  raisedForVoting: false,
                })),
              ),
              raisedForVotingPlayers: [],
              votingEntries: null,
              votingTie: null,
              votingResult: {
                type: "tieResolution",
                eliminated: false,
                eliminatedIds: tiedIds,
                playerId: null,
                nickname: "",
                votesReceived: maxVotes,
                alivePlayersCount,
                finalEntries,
                tiedIds,
              },
            };
          }

          const tiedPlayers = orderedCandidates.filter((player: any) =>
            tiedIds.includes(player.id),
          );
          return {
            players: state.players.map((player: any) => ({
              ...player,
              raisedForVoting: tiedIds.includes(player.id),
            })),
            raisedForVotingPlayers: tiedPlayers,
            votingEntries: null,
            votingTie: {
              ids: tiedIds,
              attempts: (state.votingTie?.attempts ?? 0) + 1,
            },
          };
        }),

      resolveTieResolution: (decision: "leave" | "kick") =>
        set((state: any) => {
          const result = state.votingResult;

          if (
            result?.type !== "tieResolution" ||
            !Array.isArray(result.tiedIds)
          ) {
            return {};
          }

          const tiedIds = result.tiedIds;
          const updatedPlayers = state.players.map((player: any) => {
            if (!tiedIds.includes(player.id)) {
              return player;
            }

            if (decision === "kick") {
              return {
                ...player,
                raisedForVoting: false,
                isAlive: false,
                isVoted: true,
              };
            }

            return {
              ...player,
              raisedForVoting: false,
              isVoted: false,
            };
          });

          const normalizedPlayers = normalizePlayersOrder(updatedPlayers);

          return {
            players: normalizedPlayers,
            raisedForVotingPlayers: [],
            votingEntries: null,
            votingTie: null,
            votingResult: {
              ...result,
              eliminated: decision === "kick",
              eliminatedIds: decision === "kick" ? tiedIds : [],
              playerId: null,
              nickname: "",
              alivePlayersCount: normalizedPlayers.filter(
                (player: any) => player.isAlive,
              ).length,
            },
          };
        }),

      clearVotingResult: () => set({ votingResult: null }),

      clearRaisedForVoting: () =>
        set((state: any) => ({
          players: state.players.map((player: any) => ({
            ...player,
            raisedForVoting: false,
          })),
          raisedForVotingPlayers: [],
          votingEntries: null,
          votingTie: null,
        })),

      removeRaisedForVoting: (playerId: number) =>
        set((state: any) => ({
          players: state.players.map((player: any) =>
            player.id === playerId
              ? { ...player, raisedForVoting: false }
              : player,
          ),
          raisedForVotingPlayers: state.raisedForVotingPlayers.filter(
            (player: any) => player.id !== playerId,
          ),
        })),

      resetForLobby: () =>
        set((state: any) => ({
          phase: "lobby",
          players: normalizePlayersOrder(
            state.players.map((player: any, index: number) => ({
              ...player,
              id: player.id ?? index + 1,
              nickname: player.nickname,
              tableOrder: player.tableOrder ?? index + 1,
              role: "Citizen",
              isAlive: true,
              fouls: 0,
              isVoted: false,
              votesReceived: 0,
              raisedForVoting: false,
              pendingMafiaKill: false,
              pendingManiacKill: false,
              pendingThiefBlock: false,
              immunityNights: 0,
            })),
          ),
          raisedForVotingPlayers: [],
          votingEntries: null,
          votingTie: null,
          votingResult: null,
          playersCount: state.players.length,
          speechTimer: state.speechTimer,
          dayTimerSecondsLeft: state.speechTimer,
          isDayTimerRunning: false,
          finalWordTimerSecondsLeft: state.finalWordTimer,
          isFinalWordTimerRunning: false,
          round: 1,
          lastNightTargets: {},
          selectedGameRoles: state.selectedGameRoles,
        })),

      killPlayer: (playerId: number) =>
        set((state: any) => ({
          players: normalizePlayersOrder(
            state.players.map((player: any) =>
              player.id === playerId ? { ...player, isAlive: false } : player,
            ),
          ),
        })),

      updateSelectedRoleCount: (role: string, count: number) =>
        set((state: any) => ({
          selectedGameRoles: {
            ...state.selectedGameRoles,
            [role]: Math.max(0, count),
          },
        })),

      setPlayerImmunity: (playerId: number, nights: number) =>
        set((state: any) => ({
          players: state.players.map((player: any) =>
            player.id === playerId
              ? { ...player, immunityNights: Math.max(0, nights) }
              : player,
          ),
        })),

      setMafiaNightTarget: (playerId: number) =>
        set((state: any) => ({
          players: state.players.map((player: any) => ({
            ...player,
            pendingMafiaKill:
              player.id === playerId && (player.immunityNights ?? 0) <= 0,
          })),
        })),

      setManiacNightTarget: (playerId: number) =>
        set((state: any) => ({
          players: state.players.map((player: any) => ({
            ...player,
            pendingManiacKill:
              player.id === playerId && (player.immunityNights ?? 0) <= 0,
          })),
        })),

      setThiefNightTarget: (playerId: number) =>
        set((state: any) => {
          const blocksDon =
            state.blockedDonRestriction !== "check" &&
            state.players.some(
              (player: any) => player.id === playerId && player.role === "Don",
            );
          const cancelled = blocksDon
            ? state.players.find((player: any) => player.pendingMafiaKill)
            : undefined;

          return {
            thiefCancelledMafiaKillId: cancelled?.id ?? null,
            players: state.players.map((player: any) => ({
              ...player,
              pendingThiefBlock: player.id === playerId,
              pendingMafiaKill: blocksDon ? false : player.pendingMafiaKill,
            })),
          };
        }),

      clearMafiaNightTarget: () =>
        set((state: any) => ({
          players: state.players.map((player: any) => ({
            ...player,
            pendingMafiaKill: false,
          })),
        })),

      clearManiacNightTarget: () =>
        set((state: any) => ({
          players: state.players.map((player: any) => ({
            ...player,
            pendingManiacKill: false,
          })),
        })),

      clearThiefNightTarget: () =>
        set((state: any) => ({
          thiefCancelledMafiaKillId: null,
          players: state.players.map((player: any) => ({
            ...player,
            pendingThiefBlock: false,
            pendingMafiaKill:
              player.id === state.thiefCancelledMafiaKillId
                ? true
                : player.pendingMafiaKill,
          })),
        })),

      clearDoctorHeal: () =>
        set((state: any) => ({
          players: state.players.map((player: any) => ({
            ...player,
            pendingDoctorSave: false,
          })),
          lastNightTargets: undoNightTargetRecord(
            state.lastNightTargets,
            "doctor",
          ),
        })),

      recordNightTarget: (
        action: string,
        playerIds: number[],
        currentRound: number,
      ) =>
        set((state: any) => ({
          lastNightTargets: addNightTargetRecord(
            state.lastNightTargets,
            action,
            playerIds,
            currentRound,
          ),
        })),

      undoNightTarget: (action: string) =>
        set((state: any) => ({
          lastNightTargets: undoNightTargetRecord(
            state.lastNightTargets,
            action,
          ),
        })),

      doctorHealTarget: (playerId: number, currentRound: number) =>
        set((state: any) => {
          const lastHeal = state.lastNightTargets?.doctor;
          const samePlayerBlocked =
            lastHeal?.round === currentRound - 1 &&
            lastHeal.playerIds.includes(playerId);

          const updatedPlayers = state.players.map((player: any) => {
            if (player.id !== playerId) {
              return player;
            }

            if (samePlayerBlocked) {
              return player;
            }

            const hasMafiaKill = Boolean(player.pendingMafiaKill);
            const hasManiacKill = Boolean(player.pendingManiacKill);
            const killCount = Number(hasMafiaKill) + Number(hasManiacKill);

            if (killCount === 1) {
              return {
                ...player,
                pendingMafiaKill: false,
                pendingManiacKill: false,
              };
            }

            return player;
          });

          return {
            players: updatedPlayers,
            lastNightTargets: addNightTargetRecord(
              state.lastNightTargets,
              "doctor",
              [playerId],
              currentRound,
            ),
          };
        }),

      commitNightDeaths: () =>
        set((state: any) => ({
          players: normalizePlayersOrder(
            state.players.map((player: any) => {
              const hasMafiaKill = Boolean(player.pendingMafiaKill);
              const hasManiacKill = Boolean(player.pendingManiacKill);
              const killCount = Number(hasMafiaKill) + Number(hasManiacKill);
              const isImmune = (player.immunityNights ?? 0) > 0;
              const shouldDie = killCount > 0 && !isImmune;

              return {
                ...player,
                isAlive: player.isAlive ? !shouldDie : player.isAlive,
                pendingMafiaKill: false,
                pendingManiacKill: false,
                pendingThiefBlock: false,
                immunityNights: Math.max(0, (player.immunityNights ?? 0) - 1),
              };
            }),
          ),
        })),

      clearNightMarks: () =>
        set((state: any) => ({
          players: state.players.map((player: any) => ({
            ...player,
            pendingMafiaKill: false,
            pendingManiacKill: false,
            pendingThiefBlock: false,
          })),
        })),

      raisedForVoting: (votedId: number) => {
        set((state: any) => {
          const alreadyRaised = state.raisedForVotingPlayers.some(
            (player: any) => player.id === votedId,
          );
          const updatedPlayers = state.players.map((player: any) =>
            player.id === votedId
              ? {
                  ...player,
                  raisedForVoting: true,
                  votesReceived: alreadyRaised ? player.votesReceived : 0,
                }
              : player,
          );

          const votedPlayer = updatedPlayers.find(
            (player: any) => player.id === votedId,
          );

          if (!votedPlayer) {
            return { players: updatedPlayers };
          }

          return {
            players: updatedPlayers,
            raisedForVotingPlayers: alreadyRaised
              ? state.raisedForVotingPlayers
              : [...state.raisedForVotingPlayers, votedPlayer],
          };
        });
      },
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (state: any) => ({
        phase: state.phase,
        players: state.players,
        raisedForVotingPlayers: state.raisedForVotingPlayers,
        votingEntries: state.votingEntries,
        votingTie: state.votingTie,
        votingResult: state.votingResult,
        playersCount: state.playersCount,
        speechTimer: state.speechTimer,
        finalWordTimer: state.finalWordTimer,
        blockedDonRestriction: state.blockedDonRestriction,
        gameMode: state.gameMode,
        dayTimerSecondsLeft: state.dayTimerSecondsLeft,
        isDayTimerRunning: state.isDayTimerRunning,
        round: state.round,
        lastNightTargets: state.lastNightTargets,
        selectedGameRoles: state.selectedGameRoles,
        roleLimits: state.roleLimits,
      }),
      version: 1,
    },
  ),
);
