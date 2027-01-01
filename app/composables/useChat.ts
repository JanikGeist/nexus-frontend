// Data layer for the chat tenant of nexus-realtime (/api/chat/*).
// Thin $fetch wrappers, same-origin cookie auth (no tokens) — mirrors useTodos.ts.
//
// Live updates are not here: they arrive through useRealtime() on the topic
// `room:<id>`, which is shared with every other live feature on the platform.

export type RoomKind = "DM" | "GROUP" | "LINKED";

export interface Room {
  id: string;
  kind: RoomKind;
  title: string | null;
  createdBy: string;
  sourceType: string | null;
  sourceId: string | null;
  createdAt: string;
  updatedAt: string;
  /** Messages from other people since this viewer's read cursor. */
  unread: number;
  /** Total people in the room — `members` only carries enough to draw. */
  memberCount: number;
  /** The first few, for the list's facepile. */
  members: RoomMember[];
}

export interface RoomMember {
  userId: string;
  username: string | null;
  write: boolean;
  admin: boolean;
}

export interface Message {
  id: string;
  roomId: string;
  /** A string, not a number: seq is a BigInt server-side. */
  seq: string;
  senderId: string;
  /** Null once deleted — the tombstone keeps its place, the words do not. */
  body: string | null;
  replyToId: string | null;
  editedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
}

export function roomTopic(roomId: string): string {
  return `room:${roomId}`;
}

export function useChat() {
  const fetchRooms = () => fetchAllPages<Room>("/api/chat/rooms");
  const fetchRoom = (id: string) => $fetch<Room>(`/api/chat/rooms/${id}`);

  const createGroup = (title: string) =>
    $fetch<Room>("/api/chat/rooms", { method: "POST", body: { title } });

  /** Idempotent: the same pair always lands in the same room. */
  const openDm = (userId: string) =>
    $fetch<Room>("/api/chat/rooms/dm", { method: "POST", body: { userId } });

  const renameRoom = (id: string, title: string) =>
    $fetch<Room>(`/api/chat/rooms/${id}`, { method: "PATCH", body: { title } });

  const fetchMembers = (id: string) =>
    $fetch<RoomMember[]>(`/api/chat/rooms/${id}/members`);

  const addMember = (id: string, username: string, canInvite = false) =>
    $fetch(`/api/chat/rooms/${id}/members`, {
      method: "POST",
      body: { username, canInvite },
    });

  const setMemberAccess = (id: string, userId: string, canInvite: boolean) =>
    $fetch(`/api/chat/rooms/${id}/members/${userId}`, {
      method: "PATCH",
      body: { canInvite },
    });

  /** Also how you leave: pass your own id. */
  const leaveRoom = (id: string, userId: string) =>
    $fetch(`/api/chat/rooms/${id}/members/${userId}`, { method: "DELETE" });

  /** A page of transcript, oldest first. Omit `before` for the newest page. */
  const fetchMessages = (
    id: string,
    query: { before?: string; after?: string; limit?: number } = {},
  ) => $fetch<Message[]>(`/api/chat/rooms/${id}/messages`, { query });

  const sendMessage = (id: string, body: string, replyToId?: string) =>
    $fetch<Message>(`/api/chat/rooms/${id}/messages`, {
      method: "POST",
      body: { body, ...(replyToId ? { replyToId } : {}) },
    });

  const editMessage = (id: string, messageId: string, body: string) =>
    $fetch<Message>(`/api/chat/rooms/${id}/messages/${messageId}`, {
      method: "PATCH",
      body: { body },
    });

  const deleteMessage = (id: string, messageId: string) =>
    $fetch(`/api/chat/rooms/${id}/messages/${messageId}`, { method: "DELETE" });

  const markRead = (id: string, messageId: string) =>
    $fetch(`/api/chat/rooms/${id}/read`, {
      method: "POST",
      body: { messageId },
    });

  return {
    fetchRooms,
    fetchRoom,
    createGroup,
    openDm,
    renameRoom,
    fetchMembers,
    addMember,
    setMemberAccess,
    leaveRoom,
    fetchMessages,
    sendMessage,
    editMessage,
    deleteMessage,
    markRead,
  };
}

/** A room's display name — a DM has none of its own. */
export function roomLabel(room: Room, members: RoomMember[] = []): string {
  if (room.title) return room.title;
  if (room.kind === "DM") {
    const other = members.find((m) => m.username);
    return other?.username ?? "Direct message";
  }
  return "Untitled room";
}
