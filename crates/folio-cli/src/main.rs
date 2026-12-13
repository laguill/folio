//! `folio-cli`: inspect, render and validate `.folio` pages without a window.
//!
//! The CLI is the debugging and verification tool for the page format. It does
//! not paint ink: `folio-core` owns the model and the SVG, this binary owns the
//! arguments and the files.
//!
//! Arguments are parsed by hand: four commands do not justify a `clap`
//! dependency and its build cost in a tool the agent runs on every check.

use std::env;
use std::fs;
use std::process::ExitCode;

use folio_core::{Page, Point, Stroke, render_svg, stats};

const USAGE: &str = "\
usage:
  folio-cli inspect <page.folio> [--json]
  folio-cli render <page.folio> --out <page.svg>
  folio-cli validate <page.folio>
  folio-cli synth --out <page.folio>";

fn main() -> ExitCode {
    let args: Vec<String> = env::args().skip(1).collect();
    match run(&args) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("folio-cli: {error}");
            ExitCode::FAILURE
        }
    }
}

fn run(args: &[String]) -> Result<(), String> {
    let Some((command, rest)) = args.split_first() else {
        return Err(USAGE.to_owned());
    };
    match command.as_str() {
        "inspect" => inspect(rest),
        "render" => render(rest),
        "validate" => validate(rest),
        "synth" => synth(rest),
        "help" | "--help" | "-h" => {
            println!("{USAGE}");
            Ok(())
        }
        other => Err(format!("unknown command: {other}\n{USAGE}")),
    }
}

/// Positional paths plus the options the four commands accept.
struct Args {
    paths: Vec<String>,
    json: bool,
    out: Option<String>,
}

fn parse_args(rest: &[String]) -> Result<Args, String> {
    let mut args = Args {
        paths: Vec::new(),
        json: false,
        out: None,
    };
    let mut iter = rest.iter();
    while let Some(arg) = iter.next() {
        match arg.as_str() {
            "--json" => args.json = true,
            "--out" => {
                args.out = Some(iter.next().ok_or("--out needs a path")?.clone());
            }
            flag if flag.starts_with("--") => return Err(format!("unknown option: {flag}")),
            path => args.paths.push(path.to_owned()),
        }
    }
    Ok(args)
}

fn one_path(args: &Args) -> Result<String, String> {
    match args.paths.as_slice() {
        [path] => Ok(path.clone()),
        [] => Err(format!("missing page file\n{USAGE}")),
        _ => Err(format!("expected one page file\n{USAGE}")),
    }
}

fn load(path: &str) -> Result<Page, String> {
    let bytes = fs::read(path).map_err(|error| format!("{path}: {error}"))?;
    Page::from_bytes(&bytes).map_err(|error| format!("{path}: {error}"))
}

fn inspect(rest: &[String]) -> Result<(), String> {
    let args = parse_args(rest)?;
    let path = one_path(&args)?;
    let page = load(&path)?;
    let stats = stats(&page);

    if args.json {
        let json = serde_json::to_string_pretty(&stats).map_err(|error| error.to_string())?;
        println!("{json}");
    } else {
        let seconds = stats.duration_us as f64 / 1_000_000.0;
        println!(
            "page     {} x {}",
            num(stats.page_width),
            num(stats.page_height)
        );
        println!("strokes  {}", stats.strokes);
        println!("points   {}", stats.points);
        println!("time     {seconds:.3} s ({} us)", stats.duration_us);
        println!("cadence  {:.1} points/s", stats.points_per_second);
        println!(
            "median   {:.1} points/s per stroke",
            stats.median_points_per_second
        );
        println!(
            "pressure min {}  max {}  mean {:.3}  distinct {}",
            num(stats.pressure_min),
            num(stats.pressure_max),
            stats.pressure_mean,
            stats.pressure_distinct
        );
        println!(
            "tilt x   {} .. {}",
            num(stats.tilt_x_min),
            num(stats.tilt_x_max)
        );
        println!(
            "tilt y   {} .. {}",
            num(stats.tilt_y_min),
            num(stats.tilt_y_max)
        );
    }
    Ok(())
}

fn render(rest: &[String]) -> Result<(), String> {
    let args = parse_args(rest)?;
    let path = one_path(&args)?;
    let out = args.out.ok_or("render needs --out <page.svg>")?;
    let page = load(&path)?;
    fs::write(&out, render_svg(&page)).map_err(|error| format!("{out}: {error}"))?;
    println!("wrote {out}");
    Ok(())
}

fn validate(rest: &[String]) -> Result<(), String> {
    let args = parse_args(rest)?;
    let path = one_path(&args)?;
    load(&path)?;
    println!("{path}: valid");
    Ok(())
}

fn synth(rest: &[String]) -> Result<(), String> {
    let args = parse_args(rest)?;
    if !args.paths.is_empty() {
        return Err(format!("synth takes no positional argument\n{USAGE}"));
    }
    let out = args.out.ok_or("synth needs --out <page.folio>")?;
    let bytes = synth_page().to_bytes().map_err(|error| error.to_string())?;
    fs::write(&out, bytes).map_err(|error| format!("{out}: {error}"))?;
    println!("wrote {out}");
    Ok(())
}

/// Two strokes with fixed coordinates, pressures and times: same file bytes on
/// every run, so tests and demos can compare output instead of eyeballing it.
fn synth_page() -> Page {
    let sample = |x: f32, y: f32, pressure: f32, time_us: i64| Point {
        time_us,
        ..Point::new(x, y, pressure)
    };

    let mut page = Page::new(1280.0, 900.0);
    page.strokes.push(Stroke::new(vec![
        sample(120.0, 160.0, 0.20, 0),
        sample(160.0, 168.0, 0.35, 8_000),
        sample(200.0, 176.0, 0.50, 16_000),
        sample(240.0, 184.0, 0.65, 24_000),
    ]));
    page.strokes.push(Stroke::new(vec![
        sample(120.0, 260.0, 0.80, 40_000),
        sample(170.0, 240.0, 0.55, 48_000),
        sample(220.0, 260.0, 0.30, 56_000),
    ]));
    page
}

/// Two decimals, and `-0.0` printed as `0.00`, matching the SVG renderer.
fn num(value: f32) -> String {
    let value = if value == 0.0 { 0.0 } else { value };
    format!("{value:.2}")
}
