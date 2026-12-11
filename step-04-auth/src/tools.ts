import { z } from "zod";

// Zod schemas for input validation
export const listNotesSchema = z.object({});

export const getNoteSchema = z.object({
  id: z.string().min(1).max(100).describe("Unique ID of the note"),
});

export const createNoteSchema = z.object({
  title: z.string().min(1).max(200).describe("Title of the note"),
  content: z.string().min(1).max(5000).describe("Content of the note"),
});

export const deleteNoteSchema = z.object({
  id: z.string().min(1).max(100).describe("Unique ID of the note to delete"),
});

// Note types
export interface Note {
  id: string;
  title: string;
  content: string;
  createdAt: string;
}

// Structured responses
export interface NotesListResponse {
  notes: Note[];
  count: number;
}

export interface NoteResponse {
  note: Note;
}

export interface CreateNoteResponse {
  note: Note;
  message: string;
}

export interface DeleteNoteResponse {
  id: string;
  message: string;
}

// Tool implementations
export async function listNotes(kv: KVNamespace): Promise<NotesListResponse> {
  try {
    const list = await kv.list({ prefix: "note:" });
    const notes: Note[] = [];

    for (const item of list.keys) {
      const note = await kv.get(item.name, "json");
      if (note) {
        notes.push(note as Note);
      }
    }

    return {
      notes: notes.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
      count: notes.length,
    };
  } catch (error) {
    throw new Error(`Failed to list notes: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export async function getNote(kv: KVNamespace, id: string): Promise<NoteResponse> {
  try {
    const note = await kv.get(`note:${id}`, "json");
    if (!note) {
      throw new Error(`Note with ID "${id}" not found. Use list_notes to see available notes.`);
    }
    return { note: note as Note };
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : String(error));
  }
}

export async function createNote(
  kv: KVNamespace,
  title: string,
  content: string,
): Promise<CreateNoteResponse> {
  try {
    const id = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const note: Note = {
      id,
      title,
      content,
      createdAt: new Date().toISOString(),
    };

    await kv.put(`note:${id}`, JSON.stringify(note));

    return {
      note,
      message: `Note "${title}" created successfully with ID ${id}`,
    };
  } catch (error) {
    throw new Error(`Failed to create note: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export async function deleteNote(kv: KVNamespace, id: string): Promise<DeleteNoteResponse> {
  try {
    const note = await kv.get(`note:${id}`, "json");
    if (!note) {
      throw new Error(`Note with ID "${id}" not found. Cannot delete.`);
    }

    await kv.delete(`note:${id}`);

    return {
      id,
      message: `Note "${(note as Note).title}" deleted successfully`,
    };
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : String(error));
  }
}
