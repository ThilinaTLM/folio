fn main() {
    let argv: Vec<String> = std::env::args().skip(1).collect();
    let mut ctx = folio::Ctx::real();
    std::process::exit(folio::run(&argv, &mut ctx));
}
