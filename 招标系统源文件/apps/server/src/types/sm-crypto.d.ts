declare module 'sm-crypto' {
  export function sm3(input: string): string;
  export const sm4: {
    encrypt(msg: string, key: string, options?: { mode?: string; iv?: string }): string;
    decrypt(msg: string, key: string, options?: { mode?: string; iv?: string }): string;
  };
  const smCrypto: {
    sm3: typeof sm3;
    sm4: typeof sm4;
  };
  export default smCrypto;
}
