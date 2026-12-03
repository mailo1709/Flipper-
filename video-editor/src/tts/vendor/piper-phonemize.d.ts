export function createPiperPhonemize(opts: { print?: (l: string) => void; printErr?: (l: string) => void; locateFile?: (f: string) => string }): Promise<{ callMain(args: string[]): void }>;
