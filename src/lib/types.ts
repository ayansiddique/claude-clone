export type ModelOption = {
  id: string;
  label: string;
  description: string;
};

export const CLAUDE_MODELS: ModelOption[] = [
  {
    id: "claude-sonnet-4-5",
    label: "Claude Sonnet 4.5",
    description: "Fast, smart & balanced for everyday tasks",
  },
  {
    id: "claude-opus-4-1",
    label: "Claude Opus 4.1",
    description: "Deep reasoning & complex coding",
  },
  {
    id: "claude-haiku-4-5",
    label: "Claude Haiku 4.5",
    description: "Ultra-fast & lowest API cost",
  },
];

export type Attachment = {
  name: string;
  type: string; // MIME type
  size: number;
  data: string; // base64 for images/pdfs, or utf-8 text for code/text files
  isText?: boolean;
};

export type WebSource = {
  title: string;
  url: string;
  snippet: string;
};

export type ArtifactItem = {
  id: string;
  title: string;
  type: "html" | "svg" | "code";
  language: string;
  content: string;
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  attachments?: Attachment[];
  sources?: WebSource[];
  createdAt?: string;
};

export type Conversation = {
  id: string;
  title: string;
  model: string;
  system_prompt?: string | null;
  updated_at: string;
};
