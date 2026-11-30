declare module 'postject' {
  export function inject(
    file: string,
    resource: string,
    data: Buffer,
    options?: Record<string, unknown>,
  ): Promise<void>;
}
