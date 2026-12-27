import { describe, expect, it } from "vitest";
import {
  isBlankOrWholeNumber,
  isNfsProtocol,
  isPemBundleOrEmpty,
  isValidIPAddress,
  isValidPath,
  isValidResourceName,
  isValidStorageQuantity,
  parseHttpUrl,
  requiredText,
} from "./validate";

describe("isValidIPAddress", () => {
  it.each(["0.0.0.0", "192.168.1.1", "255.255.255.255", "10.0.0.1"])(
    "accepts %s",
    (ip) => {
      expect(isValidIPAddress(ip)).toBe(true);
    },
  );

  it.each([
    "256.1.1.1",
    "1.2.3.999",
    "1.2.3",
    "1.2.3.4.5",
    "abc.def.ghi.jkl",
    "",
    "192.168.1.1/24",
    " 192.168.1.1",
  ])("rejects %s", (ip) => {
    expect(isValidIPAddress(ip)).toBe(false);
  });
});

describe("isValidPath", () => {
  it.each(["/", "/tmp", "/var/log/app.log", "/a/b-c/d_e/f.g"])(
    "accepts %s",
    (path) => {
      expect(isValidPath(path)).toBe(true);
    },
  );

  it.each(["", "relative/path", "/path with spaces", "/path@special"])(
    "rejects %s",
    (path) => {
      expect(isValidPath(path)).toBe(false);
    },
  );
});

describe("isNfsProtocol", () => {
  it("matches nfs:// prefix", () => {
    expect(isNfsProtocol("nfs://server/share")).toBe(true);
  });

  it("trims whitespace", () => {
    expect(isNfsProtocol("  nfs://server")).toBe(true);
  });

  it("ignores the scheme's case", () => {
    expect(isNfsProtocol("NFS://server")).toBe(true);
  });

  it("rejects other protocols", () => {
    expect(isNfsProtocol("http://server")).toBe(false);
    expect(isNfsProtocol("")).toBe(false);
  });
});

describe("isValidStorageQuantity", () => {
  it.each(["10Gi", "100Mi", "500", "1.5Ti", "0.5Gi", "1024Ki", "2E", "10Pi"])(
    "accepts %s",
    (v) => {
      expect(isValidStorageQuantity(v)).toBe(true);
    },
  );

  it.each(["", "abc", "10gi", "Gi", "10 Gi", "-5Gi", "10GiB"])(
    "rejects %s",
    (v) => {
      expect(isValidStorageQuantity(v)).toBe(false);
    },
  );
});

describe("isValidResourceName", () => {
  it.each([
    ["team-a.1", true],
    ["a", true],
    ["Team", false],
    ["-a", false],
    ["a.", false],
    ["a_b", false],
  ])("%s -> %s", (name, valid) => {
    expect(isValidResourceName(name)).toBe(valid);
  });
});

describe("requiredText", () => {
  it.each([
    { value: "alice", result: true },
    { value: " alice ", result: true },
    { value: "", result: "required" },
    { value: "  ", result: "required" },
    { value: null, result: "required" },
    { value: undefined, result: "required" },
  ])("$value -> $result", ({ value, result }) => {
    expect(requiredText("required").validate(value)).toBe(result);
  });
});

describe("parseHttpUrl", () => {
  it.each([
    ["vl.example.com", "scheme"],
    ["ftp://vl", "scheme"],
    ["http://", "invalid"],
    ["http://hooks example.com", "invalid"],
  ])("%j -> %s", (value, problem) => {
    expect(parseHttpUrl(value)).toBe(problem);
  });

  it("returns the URL of an http(s) address with a host", () => {
    const parsed = parseHttpUrl("HTTPS://vl:9428/x?y=1");

    expect(parsed).toBeInstanceOf(URL);
    expect((parsed as URL).host).toBe("vl:9428");
  });
});

describe("isBlankOrWholeNumber", () => {
  it.each([
    ["", undefined, true],
    ["  ", undefined, true],
    [" 30 ", undefined, true],
    ["-1", undefined, false],
    ["1.5", undefined, false],
    ["x", undefined, false],
    ["0", { min: 1 }, false],
    ["1", { min: 1, max: 60 }, true],
    ["60", { min: 1, max: 60 }, true],
    ["61", { min: 1, max: 60 }, false],
  ])("%j within %j -> %s", (value, range, valid) => {
    expect(isBlankOrWholeNumber(value, range)).toBe(valid);
  });
});

describe("isPemBundleOrEmpty", () => {
  it("accepts empty or a PEM certificate only", () => {
    expect(isPemBundleOrEmpty("")).toBe(true);
    expect(isPemBundleOrEmpty(null)).toBe(true);
    expect(isPemBundleOrEmpty("-----BEGIN CERTIFICATE-----\nAA==")).toBe(true);
    expect(isPemBundleOrEmpty("junk")).toBe(false);
  });
});
