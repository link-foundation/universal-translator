// Store row-major RGB triples with a width, height and
// maxval prefix. The writer driver reads those integers as big-endian words.
const images = [
  [1, 1, 1, 1, 0, 0],
  [2, 1, 100, 35, 10, 0, 100, 100, 100],
  [2, 2, 255, 10, 13, 32, 255, 0, 0, 0, 255, 0, 0, 0, 255],
  [1, 2, 256, 0, 255, 256, 256, 256, 256],
  [2, 1, 65535, 65535, 0, 32768, 0, 65535, 0],
  [10, 1, 255, ...Array.from({ length: 30 }, (_, i) => 32 + 7 * i)],
];

function words(values) {
  const packed = Buffer.alloc(2 * values.length);
  values.forEach((value, i) => packed.writeUInt16BE(value, i * 2));
  return packed;
}
function binary(data) {
  return { base64: data.toString('base64') };
}
function ppm([w, h, maximum, ...channels], decorated = false) {
  const header = decorated
    ? `P6\t# comment 42\r\n${w}  \t${h}\n# maxval\n${maximum}\n`
    : `P6\n${w} ${h}\n${maximum}\n`;
  return binary(
    Buffer.concat([
      Buffer.from(header),
      maximum < 256 ? Buffer.from(channels) : words(channels),
    ])
  );
}
function grayscale([w, h, maximum, ...channels]) {
  const result = [w, h, maximum];
  for (let i = 0; i < channels.length; i += 3) {
    const gray = Math.round(
      (channels[i] * 2126 + channels[i + 1] * 7152 + channels[i + 2] * 722) /
        10000
    );
    result.push(gray, gray, gray);
  }
  return result;
}

const encode = {
  javascript: `function encode(image) {
  const bytes = [80, 54, 10];
  for (let i = 0; i < 3; i++) {
    let n = image[i];
    let place = 1;
    while (place * 10 <= n) place *= 10;
    while (place > 0) {
      bytes.push(48 + Math.floor(n / place));
      n = n % place;
      place = Math.floor(place / 10);
    }
    if (i === 0) {
      bytes.push(32);
    } else {
      bytes.push(10);
    }
  }
  for (let j = 3; j < image.length; j++) {
    if (image[2] > 255) bytes.push(Math.floor(image[j] / 256));
    bytes.push(image[j] % 256);
  }
  return bytes;
}`,
  python: `def encode(image):
    data = [80, 54, 10]
    delimiters = [32, 10, 10]
    for i in range(3):
        value = image[i]
        digits = []
        while value > 0:
            digits.append(value % 10 + 48)
            value = value // 10
        for j in range(len(digits) - 1, -1, -1):
            data.append(digits[j])
        data.append(delimiters[i])
    for k in range(3, len(image)):
        sample = image[k]
        if image[2] >= 256:
            data.append(sample // 256)
        data.append(sample % 256)
    return data`,
  go: `func encode(image []int) []int {
    result := []int{80, 54, 10}
    for i := 0; i < 3; i++ {
        power := 1
        for power <= image[i] / 10 {
            power *= 10
        }
        for power > 0 {
            result = append(result, image[i] / power % 10 + 48)
            power = power / 10
        }
        separator := 10
        if i == 0 {
            separator = 32
        }
        result = append(result, separator)
    }
    for p := 0; p < image[0] * image[1] * 3; p++ {
        v := image[p + 3]
        if image[2] > 255 {
            result = append(result, v / 256)
        }
        result = append(result, v % 256)
    }
    return result
}`,
  rust: `fn encode(image: Vec<i64>) -> Vec<i64> {
    let mut output = vec![80, 54, 10];
    for field in 0..3 {
        let n = image[field as usize];
        let mut scale = 1;
        while n / scale >= 10 {
            scale *= 10;
        }
        while scale != 0 {
            output.push(48 + n / scale % 10);
            scale = scale / 10;
        }
        if field == 0 {
            output.push(32);
        } else {
            output.push(10);
        }
    }
    for k in 3..image.len() as i64 {
        let channel = image[k as usize];
        if image[2] >= 256 {
            output.push(channel / 256);
        }
        output.push(channel % 256);
    }
    return output;
}`,
};

export const writePpm = {
  pageid: 1548,
  revision: 420517,
  runs: images.map((image) => ({
    files: { 'raster.bin': binary(words(image)) },
    written: { 'color.ppm': ppm(image) },
    stdout: '',
  })),
  javascript: `${encode.javascript}

const raw = readFileBytes("raster.bin");
const raster = [];
for (let i = 0; i < raw.length; i += 2) {
  raster.push(256 * raw[i] + raw[i + 1]);
}
const color = encode(raster);
writeFileBytes("color.ppm", color);`,
  python: `${encode.python}

raw = read_file_bytes("raster.bin")
raster = []
for i in range(1, len(raw), 2):
    raster.append(raw[i - 1] * 256 + raw[i])
output = encode(raster)
write_file_bytes("color.ppm", output)`,
  go: `${encode.go}

func main() {
    input := utReadFileBytes("raster.bin")
    bitmap := make([]int, len(input) / 2)
    for i := 0; i < len(bitmap); i++ {
        bitmap[i] = input[2 * i] * 256 + input[2 * i + 1]
    }
    encoded := encode(bitmap)
    utWriteFileBytes("color.ppm", encoded)
}`,
  rust: `${encode.rust}

fn main() {
    let input = read_file_bytes("raster.bin");
    let mut rgb: Vec<i64> = vec![];
    let mut index = 0;
    while index < input.len() as i64 {
        rgb.push(input[index as usize] * 256 + input[(index + 1) as usize]);
        index += 2;
    }
    let encoded = encode(rgb);
    write_file_bytes("color.ppm", &encoded);
}`,
};

// Valid single-image P6 input. Only one separator follows maxval, even
// when the first sample is itself whitespace or the comment marker.
export const readPpm = {
  pageid: 1557,
  revision: 417902,
  runs: images.flatMap((image) =>
    [false, true].map((comments) => ({
      files: { 'color.ppm': ppm(image, comments) },
      written: { 'gray.ppm': ppm(grayscale(image)) },
      stdout: '',
    }))
  ),
  javascript: `${encode.javascript}

function decode(bytes) {
  const image = [];
  let pos = 2;
  for (let i = 0; i < 3; i++) {
    while (bytes[pos] <= 32 || bytes[pos] === 35) {
      if (bytes[pos] === 35) {
        while (bytes[pos] !== 10 && bytes[pos] !== 13) pos++;
      }
      pos++;
    }
    let field = 0;
    while (bytes[pos] >= 48 && bytes[pos] <= 57) {
      field = 10 * field + bytes[pos] - 48;
      pos++;
    }
    image.push(field);
  }
  pos++;
  while (pos < bytes.length) {
    let sample = bytes[pos];
    pos++;
    if (image[2] > 255) {
      sample = sample * 256 + bytes[pos];
      pos++;
    }
    image.push(sample);
  }
  return image;
}

const input = readFileBytes("color.ppm");
const rgb = decode(input);
for (let i = 3; i < rgb.length; i += 3) {
  const value = Math.floor((2126 * rgb[i] + 7152 * rgb[i + 1] + 722 * rgb[i + 2] + 5000) / 10000);
  for (let j = 0; j < 3; j++) rgb[i + j] = value;
}
const gray = encode(rgb);
writeFileBytes("gray.ppm", gray);`,
  python: `${encode.python}

def decode(source):
    raster = []
    pos = 2
    while len(raster) < 3:
        if source[pos] == 35:
            while source[pos] != 10 and source[pos] != 13:
                pos += 1
        elif source[pos] > 32:
            number = 0
            while source[pos] >= 48 and source[pos] <= 57:
                number = number * 10 + source[pos] - 48
                pos += 1
            raster.append(number)
            pos -= 1
        pos += 1
    pos += 1
    for i in range(raster[0] * raster[1] * 3):
        if raster[2] < 256:
            raster.append(source[pos])
            pos += 1
        else:
            raster.append(256 * source[pos] + source[pos + 1])
            pos += 2
    return raster

raw = read_file_bytes("color.ppm")
pixels = decode(raw)
for i in range(3, len(pixels), 3):
    gray = (pixels[i] * 2126 + pixels[i + 1] * 7152 + pixels[i + 2] * 722 + 5000) // 10000
    pixels[i] = gray
    pixels[i + 1] = gray
    pixels[i + 2] = gray
output = encode(pixels)
write_file_bytes("gray.ppm", output)`,
  go: `${encode.go}

func decode(input []int) []int {
    bitmap := []int{0, 0, 0}
    p := 2
    for field := 0; field < 3; field++ {
        for input[p] <= 32 || input[p] == 35 {
            if input[p] == 35 {
                for input[p] != 10 && input[p] != 13 {
                    p++
                }
            }
            p++
        }
        for input[p] >= 48 && input[p] <= 57 {
            bitmap[field] = 10 * bitmap[field] + input[p] - 48
            p++
        }
    }
    stride := 1
    if bitmap[2] >= 256 {
        stride = 2
    }
    for i := p + 1; i < len(input); i += stride {
        color := input[i]
        if stride == 2 {
            color = color * 256 + input[i + 1]
        }
        bitmap = append(bitmap, color)
    }
    return bitmap
}

func main() {
    bytes := utReadFileBytes("color.ppm")
    img := decode(bytes)
    for i := 1; i <= img[0] * img[1]; i++ {
        start := 3 * i
        value := (img[start] * 2126 + img[start + 1] * 7152 + img[start + 2] * 722 + 5000) / 10000
        for j := start; j < start + 3; j++ {
            img[j] = value
        }
    }
    output := encode(img)
    utWriteFileBytes("gray.ppm", output)
}`,
  rust: `${encode.rust}

fn decode(data: Vec<i64>) -> Vec<i64> {
    let mut image: Vec<i64> = vec![];
    let mut offset = 2;
    while (image.len() as i64) < 3 {
        let c = data[offset as usize];
        if c == 35 {
            while data[offset as usize] != 10 && data[offset as usize] != 13 {
                offset += 1;
            }
        } else if c <= 32 {
            offset += 1;
        } else {
            let mut field = 0;
            while data[offset as usize] >= 48 && data[offset as usize] <= 57 {
                field = field * 10 + data[offset as usize] - 48;
                offset += 1;
            }
            image.push(field);
        }
    }
    offset += 1;
    while offset < data.len() as i64 {
        if image[2] >= 256 {
            image.push(data[offset as usize] * 256 + data[(offset + 1) as usize]);
            offset += 2;
        } else {
            image.push(data[offset as usize]);
            offset += 1;
        }
    }
    return image;
}

fn main() {
    let bytes = read_file_bytes("color.ppm");
    let mut pixels = decode(bytes);
    let mut pos = 3;
    while pos < pixels.len() as i64 {
        let red = pixels[pos as usize];
        let green = pixels[(pos + 1) as usize];
        let blue = pixels[(pos + 2) as usize];
        let gray = (red * 2126 + green * 7152 + blue * 722 + 5000) / 10000;
        for i in 0..3 {
            pixels[(pos + i) as usize] = gray;
        }
        pos += 3;
    }
    let gray = encode(pixels);
    write_file_bytes("gray.ppm", &gray);
}`,
};
