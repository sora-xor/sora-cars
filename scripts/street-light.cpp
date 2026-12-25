// Diffuse light transport for the arcade shopping streets. No runtime dependency.
// Input is generated in bake-street-light.ts. Units are metres, +Y up.
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <thread>
#include <vector>
using namespace std;
struct V {
  float x, y, z;
  V operator+(V b) const { return {x + b.x, y + b.y, z + b.z}; }
  V operator-(V b) const { return {x - b.x, y - b.y, z - b.z}; }
  V operator*(float s) const { return {x * s, y * s, z * s}; }
  float dot(V b) const { return x * b.x + y * b.y + z * b.z; }
  V cross(V b) const { return {y * b.z - z * b.y, z * b.x - x * b.z, x * b.y - y * b.x}; }
  V unit() const { return *this * (1 / sqrtf(dot(*this))); }
  float axis(int k) const { return k == 0 ? x : k == 1 ? y : z; }
};
struct Triangle {
  V p, e, f;
  float rho, emission;
};
struct Section {
  V p;
  float ax, az, width;
};
static_assert(sizeof(Triangle) == 11 * sizeof(float) && sizeof(Section) == 6 * sizeof(float));
struct Ray {
  V o, d, inv;
};
struct Node {
  V lo{1e8f, 1e8f, 1e8f}, hi{-1e8f, -1e8f, -1e8f};
  int start, end, split = -1, left = 0, right = 0;
  void grow(V p) {
    lo = {min(lo.x, p.x), min(lo.y, p.y), min(lo.z, p.z)};
    hi = {max(hi.x, p.x), max(hi.y, p.y), max(hi.z, p.z)};
  }
  bool overlaps(const Ray &r, float limit) const {
    float a = (lo.x - r.o.x) * r.inv.x, b = (hi.x - r.o.x) * r.inv.x;
    float c = (lo.y - r.o.y) * r.inv.y, d = (hi.y - r.o.y) * r.inv.y;
    float e = (lo.z - r.o.z) * r.inv.z, f = (hi.z - r.o.z) * r.inv.z;
    return max(max(min(a, b), min(c, d)), max(.002f, min(e, f))) <=
           min(min(max(a, b), max(c, d)), min(limit, max(e, f)));
  }
};
vector<Triangle> mesh;
vector<Node> tree;
int build(int a, int b) {
  int id = int(tree.size());
  tree.emplace_back();
  Node n;
  n.start = a;
  n.end = b;
  for (int i = a; i < b; ++i) {
    const Triangle &t = mesh[i];
    n.grow(t.p);
    n.grow(t.p + t.e);
    n.grow(t.p + t.f);
  }
  if (b - a > 6) {
    V v = n.hi - n.lo;
    int k = n.split = v.x > max(v.y, v.z) ? 0 : v.y > v.z ? 1 : 2;
    auto centre = [k](const Triangle &t) { return t.p.axis(k) * 3 + t.e.axis(k) + t.f.axis(k); };
    float mid = 1.5f * (n.lo.axis(k) + n.hi.axis(k));
    int m =
        partition(mesh.begin() + a, mesh.begin() + b, [&](const Triangle &t) { return centre(t) < mid; }) -
        mesh.begin();
    if (m <= a + (b - a) / 16 || m >= b - (b - a) / 16) {
      m = (a + b) / 2;
      nth_element(mesh.begin() + a, mesh.begin() + m, mesh.begin() + b,
                  [&](const Triangle &l, const Triangle &r) { return centre(l) < centre(r); });
    }
    n.left = build(a, m);
    n.right = build(m, b);
  }
  tree[id] = n;
  return id;
}
int trace(V p, V d, float &dist, bool any = false) {
  auto inv = [](float x) { return abs(x) > 1e-9f ? 1 / x : 1e10f; };
  Ray r{p, d, {inv(d.x), inv(d.y), inv(d.z)}};
  int stack[128] = {0}, top = 1, hit = -1;
  while (top) {
    const Node &n = tree[stack[--top]];
    if (!n.overlaps(r, dist))
      continue;
    if (n.split >= 0) {
      bool reverse = d.axis(n.split) < 0;
      if (top > 125)
        abort();
      stack[top++] = reverse ? n.left : n.right;
      stack[top++] = reverse ? n.right : n.left;
      continue;
    }
    for (int i = n.start; i < n.end; ++i) {
      const Triangle &t = mesh[i];
      V q = d.cross(t.f);
      float det = t.e.dot(q);
      if (abs(det) < 1e-9f)
        continue;
      V a = p - t.p;
      float u = a.dot(q) / det;
      if (u < 0 || u > 1)
        continue;
      V w = a.cross(t.e);
      float v = d.dot(w) / det;
      if (v < 0 || u + v > 1)
        continue;
      float s = t.f.dot(w) / det;
      if (s > .002f && s < dist) {
        dist = s;
        hit = i;
        if (any)
          return hit;
      }
    }
  }
  return hit;
}
struct Generator {
  uint32_t state;
  float next() {
    state ^= state << 13;
    state ^= state >> 17;
    state ^= state << 5;
    return (state >> 8) * 5.96046448e-8f;
  }
};
V hemisphere(V n, float u, float v) {
  V tangent = (abs(n.y) < .98f ? V{0, 1, 0} : V{0, 0, 1}).cross(n).unit();
  float angle = 6.2831853f * v;
  return (tangent * cosf(angle) + n.cross(tangent) * sinf(angle)) * sqrtf(u) + n * sqrtf(1 - u);
}
constexpr int rows = 32, width = 2048, run = width - 2;
struct Probe {
  V energy{};
  float valid = 0;
};
V sun;
// Channel basis: skylight, indirect sun and light arriving from luminous panels.
// Direct sunlight is reserved for the runtime shadow map. Keep the terms separate
// to allow changing intensity, weather, lamp colours and exposure after baking.
Probe sample(Section section, int side, int row, uint32_t seed) {
  V out = {section.ax * side, 0, section.az * side};
  V start = section.p + out * (section.width + 1.2f) + V{0, (row + .5f) * .4f, 0};
  float distance = 10;
  int face = trace(start, out, distance);
  if (face < 0)
    return {};
  V p0 = start + out * (distance - .042f);
  Generator rng{seed};
  V total{};
  constexpr int paths = 96;
  float rotation = rng.next();
  for (int path = 0; path < paths; ++path) {
    V p = p0, d = hemisphere(out * -1, (path + rng.next()) / paths, rotation + path * .61803398875f);
    float throughput = 1;
    for (int bounce = 0; bounce < 4; ++bounce) {
      // The road is an absorbing, diffuse receiver local to this section.
      float plane = d.y < -.0001f ? (section.p.y - p.y) / d.y : 1000;
      float len = min(plane, 54.f);
      int hit = trace(p, d, len);
      V n;
      float rho;
      if (hit < 0) {
        if (plane > 54) {
          if (d.y > 0)
            total.x += throughput * (.72f + .56f * d.y);
          break;
        }
        n = {0, 1, 0};
        rho = .115f;
      } else {
        const auto &tri = mesh[hit];
        n = tri.e.cross(tri.f).unit();
        if (n.dot(d) > 0)
          n = n * -1;
        total.z += throughput * tri.emission;
        rho = tri.rho;
      }
      p = p + d * len + n * .007f;
      throughput *= rho;
      float incidence = n.dot(sun);
      float reach = 70;
      if (incidence > 0 && trace(p, sun, reach, true) < 0)
        total.y += throughput * incidence;
      if (throughput < .003f)
        break;
      // Keep the random sequence independent of argument evaluation order.
      const float u = rng.next();
      const float v = rng.next();
      d = hemisphere(n, u, v);
    }
  }
  return {total * (1.f / paths), 1};
}
int main(int argc, char **argv) {
  if (argc != 3)
    return 1;
  ifstream f(argv[1], ios::binary);
  float pre[3];
  if (!f.read((char *)pre, sizeof pre) || pre[0] <= 0 || pre[0] > 50000)
    return 2;
  int count = int(pre[0]);
  sun = {cosf(pre[1]) * cosf(pre[2]), sinf(pre[2]), sinf(pre[1]) * cosf(pre[2])};
  vector<Section> sections(count);
  if (!f.read((char *)sections.data(), sizeof(Section) * count))
    return 3;
  Triangle tri;
  while (f.read((char *)&tri, sizeof tri))
    mesh.push_back(tri);
  if (mesh.empty() || f.gcount())
    return 4;
  build(0, int(mesh.size()));
  vector<Probe> probes(count * rows * 2);
  auto index = [count](int x, int y, int side) { return (side * rows + y) * count + x; };
  atomic<int> task{0};
  vector<thread> threads;
  for (unsigned k = 0; k < min(8u, max(1u, thread::hardware_concurrency())); ++k)
    threads.emplace_back([&] {
      for (int i; (i = task.fetch_add(1)) < count * 2;) {
        int s = i % 2, x = i / 2;
        for (int y = 0; y < rows; ++y) {
          int j = index(x, y, s);
          probes[j] = sample(sections[x], s ? 1 : -1, y, uint32_t(j + 1) * 2654435761u);
        }
      }
    });
  for (auto &t : threads)
    t.join();
  // A small bilateral filter preserves deep eave shadows. Duplicate the
  // border columns so bilinear sampling is continuous across page turns.
  int pages = (count + run - 1) / run;
  vector<uint8_t> bytes(width * pages * rows * 2 * 4);
  int used = 0;
  for (int i = 0; i < pages; ++i)
    for (int s = 0; s < 2; ++s)
      for (int y = 0; y < rows; ++y)
        for (int u = 0; u < width; ++u) {
          int x = clamp(i * run + u - 1, 0, count - 1);
          Probe a = probes[index(x, y, s)];
          V sum{};
          float weight = 0;
          for (int v = max(0, y - 1); v <= min(rows - 1, y + 1); ++v)
            for (int h = max(0, x - 2); h <= min(count - 1, x + 2); ++h) {
              Probe b = probes[index(h, v, s)];
              float delta = abs(a.energy.x - b.energy.x);
              float w =
                  b.valid * (v == y ? 2.f : 1.f) * (3 - abs(h - x)) / (1 + a.valid * 36 * delta * delta);
              sum = sum + b.energy * w;
              weight += w;
            }
          if (weight <= 0)
            continue;
          ++used;
          V avg = sum * (1 / weight);
          int j = ((i * rows * 2 + s * rows + y) * width + u) * 4;
          auto quant = [](float x) { return uint8_t(clamp(roundf(255 * sqrtf(x)), 0.f, 255.f)); };
          bytes[j] = quant(avg.x);
          bytes[j + 1] = quant(avg.y * 6);
          bytes[j + 2] = quant(avg.z * 2);
          bytes[j + 3] = a.valid ? 255 : uint8_t(min(200.f, weight * 10));
        }
  printf("%i filtered probes, %zu bytes\n", used, bytes.size());
  ofstream output(argv[2], ios::binary);
  output.write((char *)bytes.data(), bytes.size());
  return used && output ? 0 : 5;
}
