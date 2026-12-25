export function mapParallel<T, R>(items: readonly T[], work: (item: T, index: number) => Promise<R>, limit?: number): Promise<R[]>;
export function digestFile(path: string, algorithm?: 'sha256' | 'blake3'): Promise<string>;
export function cloneTree(source: string, destination: string): Promise<void>;
export function cloneFiles(files: readonly { source: string; target: string }[]): Promise<void>;
