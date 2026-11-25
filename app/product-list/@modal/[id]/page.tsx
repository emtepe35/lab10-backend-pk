// pusty stan modala po zamknięciu (powrót z /product-list/<id>/image na /product-list/<id>);
// bez tego slot zachowałby otwarty modal przy nawigacji klientowej
export default function ModalEmpty() {
  return null;
}
