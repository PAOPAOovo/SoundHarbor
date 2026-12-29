const fs = require('node:fs')
const path = require('node:path')
const { safeStorage } = require('electron')

function load(file) {
  if (!fs.existsSync(file)) return ''
  return safeStorage.decryptString(fs.readFileSync(file))
}

function save(file, text) {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows 凭据保护不可用')
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const temporary = file + '.tmp'
  fs.writeFileSync(temporary, safeStorage.encryptString(text))
  fs.renameSync(temporary, file)
}

function clear(file) {
  try { fs.unlinkSync(file) } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}

module.exports = { load, save, clear }
