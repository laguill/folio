use folio_core::{Point, Stroke};

fn main() {
    let stroke = Stroke::new(vec![Point::new(0.0, 0.0, 0.5), Point::new(1.0, 1.0, 0.8)]);
    let bounds = stroke
        .bounds()
        .map(|bounds| (bounds.min_x, bounds.min_y, bounds.max_x, bounds.max_y));

    println!("folio {} bounds={bounds:?}", env!("CARGO_PKG_VERSION"));
}
