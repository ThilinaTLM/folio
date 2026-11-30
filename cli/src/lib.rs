//! The `folio` command line client. See docs/architecture/cli.md.
pub mod args;
pub mod backend;
pub mod cli;
pub mod client;
pub mod commands;
pub mod config;
pub mod contract;
pub mod ctx;
pub mod error;
pub mod names;
pub mod output;
pub mod share_ref;
pub mod skills;
pub mod tree;
pub mod util;
pub mod validate;
pub mod version;
pub mod wire;
pub mod zipx;

pub use cli::run;
pub use ctx::Ctx;
