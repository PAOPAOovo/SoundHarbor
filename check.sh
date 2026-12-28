#!/bin/bash
set -eu
swiftc -swift-version 5 -target arm64-apple-macosx14.0 -module-cache-path ../swiftcache -typecheck Sources/*.swift
