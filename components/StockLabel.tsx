export default function StockLabel({ amount }: { amount: number }) {
  return amount > 0 ? (
    <span className="font-medium text-green-800">Dostępny ({amount} szt.)</span>
  ) : (
    <span className="font-medium text-red-700">Niedostępny (0 szt.)</span>
  );
}
