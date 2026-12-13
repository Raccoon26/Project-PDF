declare module 'pako' {
  export class Inflate {
    constructor(options: { chunkSize: number });
    onData(chunk: Uint8Array): void;
    push(chunk: Uint8Array, final: boolean): boolean;
    readonly err: number;
    readonly ended: boolean;
  }
}
