export class Blake3 {
  update(bytes: Uint8Array): this;
  digest(): Buffer;
}
