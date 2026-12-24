interface PromptRequest {
  title: string;
  label: string;
  resolve: (value: string | null) => void;
}

export const editorPrompt = $state<{ request: PromptRequest | null }>({ request: null });

export function answerPrompt(value: string | null): void {
  const { request } = editorPrompt;
  editorPrompt.request = null;
  request?.resolve(value);
}

export function askText(title: string, label: string): Promise<string | null> {
  answerPrompt(null);
  return new Promise((resolve) => {
    editorPrompt.request = { label, resolve, title };
  });
}
