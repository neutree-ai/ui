/** A server message as it was written, under the sentence that explains it. */
export const ErrorDetail = ({ text }: { text: string }) => (
  <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-5 text-foreground">
    {text}
  </pre>
);
