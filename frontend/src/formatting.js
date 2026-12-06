export function euros(amount) {
  const [whole, cents] = amount.split(".");
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${cents} €`;
}

export function shortId(id) {
  return id.slice(0, 8);
}
