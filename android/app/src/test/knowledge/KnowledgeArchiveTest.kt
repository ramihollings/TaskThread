package com.taskthread.app

import java.io.ByteArrayInputStream

fun main() {
  val sample = """{"notes":[{"text":"Ravens #birds 🪶"}]}"""
  val secret = "a disposable test phrase"
  val file = KnowledgeArchive.seal(sample, secret)
  check(KnowledgeArchive.open(ByteArrayInputStream(file), secret) == sample)
  check(!file.contentEquals(KnowledgeArchive.seal(sample,secret)))
  check(runCatching { KnowledgeArchive.open(ByteArrayInputStream(file), "another test phrase") }.isFailure)
  check(runCatching { KnowledgeArchive.open(ByteArrayInputStream(file.copyOf(20)), secret) }.isFailure)
  file[file.lastIndex] = file.last().inc()
  check(runCatching { KnowledgeArchive.open(ByteArrayInputStream(file),secret) }.isFailure)
  println("Archive round trip, unique output, wrong password, truncation and integrity checks passed.")
}
