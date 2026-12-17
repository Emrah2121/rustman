//! Storage for secrets: auth passwords, tokens, API keys and secret
//! environment variables.
//!
//! Secrets never go into the SQLite database. In the app they live in the
//! operating system's credential store (Windows Credential Manager, macOS
//! Keychain, Linux Secret Service); tests use an in-memory store.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use crate::{AppError, AppResult};

/// Service name under which all Rustman secrets are stored.
pub const SERVICE: &str = "dev.rustman.app";

pub trait SecretStore: Send + Sync {
    fn get(&self, key: &str) -> AppResult<Option<String>>;
    /// Stores a value; an empty value deletes the entry.
    fn set(&self, key: &str, value: &str) -> AppResult<()>;
    /// Deletes an entry; deleting a missing entry is not an error.
    fn delete(&self, key: &str) -> AppResult<()>;
}

/// Shared handle managed as Tauri state.
#[derive(Clone)]
pub struct Secrets(pub Arc<dyn SecretStore>);

impl Secrets {
    pub fn keyring() -> Self {
        Self(Arc::new(KeyringStore))
    }

    pub fn in_memory() -> Self {
        Self(Arc::new(MemoryStore::default()))
    }
}

impl std::ops::Deref for Secrets {
    type Target = dyn SecretStore;
    fn deref(&self) -> &Self::Target {
        self.0.as_ref()
    }
}

fn keyring_error(err: keyring::Error) -> AppError {
    // keyring errors never contain the secret itself.
    AppError::Secret(format!(
        "The system credential store is not available: {err}"
    ))
}

/// OS credential store.
///
/// Windows Credential Manager limits one entry to 2560 bytes (1280 UTF-16
/// units), which long tokens such as JWTs can exceed. Long values are split
/// into chunks stored under `<key>#<n>`; the main entry then holds a marker
/// with the chunk count.
pub struct KeyringStore;

const CHUNK_UNITS: usize = 1000;
const CHUNK_MARKER: &str = "\u{1}rustman-chunks:";

impl KeyringStore {
    fn entry(key: &str) -> AppResult<keyring::Entry> {
        keyring::Entry::new(SERVICE, key).map_err(keyring_error)
    }

    fn read(key: &str) -> AppResult<Option<String>> {
        match Self::entry(key)?.get_password() {
            Ok(v) => Ok(Some(v)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(keyring_error(e)),
        }
    }

    fn remove(key: &str) -> AppResult<()> {
        match Self::entry(key)?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(keyring_error(e)),
        }
    }

    fn chunk_count(main: &str) -> Option<usize> {
        main.strip_prefix(CHUNK_MARKER)?.parse().ok()
    }
}

/// Splits a string into pieces of at most `max` UTF-16 units, on char boundaries.
pub(crate) fn split_utf16(value: &str, max: usize) -> Vec<&str> {
    let mut parts = Vec::new();
    let mut start = 0;
    let mut units = 0;
    for (i, c) in value.char_indices() {
        if units + c.len_utf16() > max {
            parts.push(&value[start..i]);
            start = i;
            units = 0;
        }
        units += c.len_utf16();
    }
    if start < value.len() || parts.is_empty() {
        parts.push(&value[start..]);
    }
    parts
}

impl SecretStore for KeyringStore {
    fn get(&self, key: &str) -> AppResult<Option<String>> {
        let Some(main) = Self::read(key)? else {
            return Ok(None);
        };
        let Some(count) = Self::chunk_count(&main) else {
            return Ok(Some(main));
        };
        let mut value = String::new();
        for i in 0..count {
            match Self::read(&format!("{key}#{i}"))? {
                Some(part) => value.push_str(&part),
                // A missing chunk means the value is damaged; treat it as unset.
                None => return Ok(None),
            }
        }
        Ok(Some(value))
    }

    fn set(&self, key: &str, value: &str) -> AppResult<()> {
        self.delete(key)?;
        if value.is_empty() {
            return Ok(());
        }
        let parts = split_utf16(value, CHUNK_UNITS);
        if parts.len() == 1 {
            return Self::entry(key)?.set_password(value).map_err(keyring_error);
        }
        for (i, part) in parts.iter().enumerate() {
            Self::entry(&format!("{key}#{i}"))?
                .set_password(part)
                .map_err(keyring_error)?;
        }
        Self::entry(key)?
            .set_password(&format!("{CHUNK_MARKER}{}", parts.len()))
            .map_err(keyring_error)
    }

    fn delete(&self, key: &str) -> AppResult<()> {
        if let Some(count) = Self::read(key)?.as_deref().and_then(Self::chunk_count) {
            for i in 0..count {
                Self::remove(&format!("{key}#{i}"))?;
            }
        }
        Self::remove(key)
    }
}

/// In-memory store for tests.
#[derive(Default)]
pub struct MemoryStore(Mutex<HashMap<String, String>>);

impl MemoryStore {
    fn map(&self) -> std::sync::MutexGuard<'_, HashMap<String, String>> {
        self.0.lock().unwrap_or_else(|e| e.into_inner())
    }
}

impl SecretStore for MemoryStore {
    fn get(&self, key: &str) -> AppResult<Option<String>> {
        Ok(self.map().get(key).cloned())
    }

    fn set(&self, key: &str, value: &str) -> AppResult<()> {
        if value.is_empty() {
            self.map().remove(key);
        } else {
            self.map().insert(key.to_string(), value.to_string());
        }
        Ok(())
    }

    fn delete(&self, key: &str) -> AppResult<()> {
        self.map().remove(key);
        Ok(())
    }
}

// ------------------------------------------------------------------ keys

/// Key of a saved request's auth secret, e.g. `request/<id>/bearer.token`.
pub fn request_key(request_id: &str, field: &str) -> String {
    format!("request/{request_id}/{field}")
}

/// Key of a secret environment variable's value.
pub fn variable_key(environment_id: &str, variable_id: &str) -> String {
    format!("environment/{environment_id}/{variable_id}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn memory_store_set_get_delete() {
        let s = Secrets::in_memory();
        assert_eq!(s.get("a").unwrap(), None);
        s.set("a", "secret").unwrap();
        assert_eq!(s.get("a").unwrap().as_deref(), Some("secret"));
        s.set("a", "").unwrap();
        assert_eq!(s.get("a").unwrap(), None);
        s.delete("missing").unwrap();
    }

    #[test]
    fn split_utf16_respects_limit_and_char_boundaries() {
        assert_eq!(split_utf16("", 3), vec![""]);
        assert_eq!(split_utf16("abcdefg", 3), vec!["abc", "def", "g"]);
        // "😀" is two UTF-16 units and must not be split.
        assert_eq!(split_utf16("a😀b", 2), vec!["a", "😀", "b"]);
        let long = "x".repeat(2500);
        let parts = split_utf16(&long, CHUNK_UNITS);
        assert_eq!(parts.len(), 3);
        assert_eq!(parts.concat(), long);
    }

    /// Round-trips a long value through the real OS store. Run manually with
    /// `cargo test -- --ignored` on a machine with a credential store.
    #[test]
    #[ignore]
    fn keyring_round_trip_long_value() {
        let store = KeyringStore;
        let key = "test/keyring_round_trip_long_value";
        let value = "token-".repeat(700);
        store.set(key, &value).unwrap();
        assert_eq!(store.get(key).unwrap().as_deref(), Some(value.as_str()));
        store.delete(key).unwrap();
        assert_eq!(store.get(key).unwrap(), None);
    }
}
