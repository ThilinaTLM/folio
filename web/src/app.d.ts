declare global {
  namespace App {}
}

declare module '*.css?raw' {
  const content: string;
  export default content;
}

export {};
