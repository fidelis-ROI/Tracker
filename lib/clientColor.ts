// Paleta de cores para clientes no kanban — tons vivos mas suaves, legíveis sobre o card escuro.
export const CLIENT_COLORS = [
  "#A78BFA", // violeta
  "#60A5FA", // azul
  "#34D399", // verde
  "#F472B6", // rosa
  "#FBBF24", // âmbar
  "#F87171", // vermelho
  "#2DD4BF", // teal
  "#C084FC", // roxo
  "#FB923C", // laranja
  "#4ADE80", // verde-limão
  "#38BDF8", // céu
  "#E879F9", // fúcsia
] as const;

// Cor automática estável derivada do id (mesmo cliente → sempre a mesma cor).
export function autoClientColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return CLIENT_COLORS[hash % CLIENT_COLORS.length];
}

// Cor efetiva do cliente: a escolhida, ou a automática se não houver.
export function clientColor(client: { id: string; color?: string | null }): string {
  return client.color || autoClientColor(client.id);
}
