object Main {
  def main(arguments: Array[String]): Unit = {
    for (length <- 1 to 5) {
      for (position <- 1 to length) {
        print("*")
      }
      println("")
    }
  }
}
