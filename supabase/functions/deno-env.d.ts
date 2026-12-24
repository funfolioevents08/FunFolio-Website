// Tells VS Code what the Deno runtime provides inside Supabase Edge Functions.
// Only used by the editor for type-checking; Supabase ignores it when the function is deployed.
declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};
