declare module '*entry-server.js' {
  export const publicBackend: { origin: string; key: string };
  export function render(url: string, catalogue: import('../src/lib/catalogue').PublicHack[] | null): {
    status: number;
    location?: string;
    html?: string;
    head?: string;
    data?: string;
  };
}
declare module '*.html' {
  const text: string;
  export default text;
}
