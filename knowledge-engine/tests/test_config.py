import json

import pytest

from app import config


def test_read_data_dir_resolves_relative(tmp_path, monkeypatch):
    cfg = tmp_path / "local-config.json"
    cfg.write_text(json.dumps({"dataDir": "./data"}), encoding="utf-8")
    monkeypatch.setattr(config, "LOCAL_CONFIG_PATH", cfg)
    monkeypatch.setattr(config, "PROJECT_ROOT", tmp_path)
    assert config.read_data_dir() == (tmp_path / "data").resolve()


def test_read_data_dir_missing_file(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "LOCAL_CONFIG_PATH", tmp_path / "missing.json")
    with pytest.raises(RuntimeError):
        config.read_data_dir()


def test_data_dir_locks_after_first_read(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "_locked_data_dir", None)
    first = tmp_path / "first"
    second = tmp_path / "second"
    monkeypatch.setattr(config, "read_data_dir", lambda: first)
    assert config.data_dir() == first
    monkeypatch.setattr(config, "read_data_dir", lambda: second)
    assert config.data_dir() == first
