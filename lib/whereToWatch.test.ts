import { describe, expect, it } from "vitest";
import { buildWhereToWatch, channelBase, serviceName, summarizeNames } from "./whereToWatch";

const p = (id: number, name: string) => ({ provider_id: id, provider_name: name, logo_path: `/${id}.png` });
const LINK = "https://www.themoviedb.org/movie/1/watch?locale=US";

const HBO = p(1899, "HBO Max");
const HBO_CH = p(1825, "HBO Max Amazon Channel");
const TNT = p(363, "TNT");
const TBS = p(506, "TBS");
const TRU = p(507, "tru TV");
const FUBO = p(257, "fuboTV");
const PARA = p(2303, "Paramount Plus Premium");
const AMZ = p(10, "Amazon Video");
const APPLE = p(2, "Apple TV Store");
const GOOGLE = p(3, "Google Play Movies");
const YT = p(192, "YouTube");

const names = (list: { name: string }[]) => list.map((x) => x.name);

describe("buildWhereToWatch", () => {
  it("one of mine: one Watch on button, others in Also on, rent/buy collapsed (Barbie)", () => {
    const m = buildWhereToWatch({ flatrate: [TNT, HBO, TBS, TRU], rent: [AMZ, APPLE], buy: [AMZ, APPLE, GOOGLE], link: LINK }, [1899], "Barbie");
    expect(m.state).toBe("yours");
    expect(names(m.watchOn)).toEqual(["HBO Max"]);
    expect(m.watchOn[0].href).toBeNull(); // no working HBO Max link, so a plain label
    expect(m.rentBuy.map((x) => x.href)).toEqual([expect.stringContaining("amazon.com"), expect.stringContaining("tv.apple.com"), expect.stringContaining("play.google.com")]);
    expect(names(m.alsoOn)).toEqual(["TNT", "TBS", "tru TV"]);
    expect(names(m.rentBuy)).toEqual(["Amazon Video", "Apple TV Store", "Google Play Movies"]);
    expect(m.rentBuyLabel).toBe("Rent or buy on");
  });

  it("several of mine: two buttons, a third goes first in Also on", () => {
    const m = buildWhereToWatch({ flatrate: [TNT, FUBO, HBO, PARA] }, [1899, 257, 2303], "Casablanca");
    expect(names(m.watchOn)).toEqual(["fuboTV", "HBO Max"]);
    expect(names(m.alsoOn)).toEqual(["Paramount+", "TNT"]);
  });

  it("names the service, not the plan", () => {
    const m = buildWhereToWatch({ flatrate: [PARA, p(1796, "Netflix Standard with Ads")] }, [2303], "X");
    expect(names(m.watchOn)).toEqual(["Paramount+"]);
    expect(names(m.alsoOn)).toEqual(["Netflix"]);
  });

  it("merges two plans of one service, and it's mine if either is", () => {
    const m = buildWhereToWatch({ flatrate: [p(1796, "Netflix Standard with Ads"), p(8, "Netflix")] }, [8], "X");
    expect(names(m.watchOn)).toEqual(["Netflix"]);
    expect(m.alsoOn).toEqual([]);
  });

  it("hides add-on channels of a service I have", () => {
    const m = buildWhereToWatch({ flatrate: [HBO_CH, HBO, TNT] }, [1899], "X");
    expect(names(m.watchOn)).toEqual(["HBO Max"]);
    expect(names(m.alsoOn)).toEqual(["TNT"]);
  });

  it("keeps add-on channels when I don't have the service, after direct services", () => {
    const m = buildWhereToWatch({ flatrate: [p(528, "AMC Plus Apple TV Channel"), p(526, "AMC+")] }, [], "X");
    expect(m.state).toBe("streaming");
    expect(names(m.chips)).toEqual(["AMC+", "AMC Plus Apple TV Channel"]);
  });

  it("streaming on none of mine: up to 3 chips, the rest in Also on", () => {
    const m = buildWhereToWatch({ flatrate: [TNT, TBS, TRU, FUBO], buy: [AMZ] }, [8], "X");
    expect(m.state).toBe("streaming");
    expect(names(m.chips)).toEqual(["TNT", "TBS", "tru TV"]);
    expect(names(m.alsoOn)).toEqual(["fuboTV"]);
    expect(m.rentBuyLabel).toBe("Buy on");
  });

  it("signed out or no services saved: nothing is mine", () => {
    const m = buildWhereToWatch({ flatrate: [HBO] }, [], "X");
    expect(m.state).toBe("streaming");
    expect(m.watchOn).toEqual([]);
    expect(names(m.chips)).toEqual(["HBO Max"]);
  });

  it("not streaming: rent/buy only, labelled by what's on offer (Dirty Hands)", () => {
    const buyOnly = buildWhereToWatch({ buy: [APPLE, GOOGLE, YT] }, [8], "Dirty Hands");
    expect(buyOnly.state).toBe("rentbuy");
    expect(buyOnly.rentBuyLabel).toBe("Buy on");
    expect(buildWhereToWatch({ rent: [APPLE] }, [], "X").rentBuyLabel).toBe("Rent on");
  });

  it("nothing anywhere", () => {
    expect(buildWhereToWatch(undefined, [8], "X").state).toBe("none");
    expect(buildWhereToWatch({}, [8], "X").state).toBe("none");
  });

  it("gives an unknown service no link at all, never TMDB's page", () => {
    const m = buildWhereToWatch({ flatrate: [FUBO], link: LINK }, [257], "X");
    expect(m.watchOn[0].href).toBeNull();
  });
});

describe("serviceName", () => {
  it("uses the canonical override and drops plan words", () => {
    expect(serviceName(2303, "Paramount Plus Premium")).toBe("Paramount+");
    expect(serviceName(1796, "Netflix Standard with Ads")).toBe("Netflix");
    expect(serviceName(1, "Netflix basic with Ads")).toBe("Netflix");
    expect(serviceName(387, "Peacock Premium Plus")).toBe("Peacock");
    expect(serviceName(8, "Netflix")).toBe("Netflix");
    expect(serviceName(5, "HBO Max Amazon Channel")).toBe("HBO Max Amazon Channel");
  });
});

describe("channelBase", () => {
  it("strips the store from a channel name", () => {
    expect(channelBase("HBO Max Amazon Channel")).toBe("HBO Max");
    expect(channelBase("AMC Plus Apple TV Channel")).toBe("AMC Plus");
    expect(channelBase("Paramount Plus Premium Amazon Channel")).toBe("Paramount Plus");
  });
});

describe("summarizeNames", () => {
  it("lists up to three, then 'and N more'", () => {
    expect(summarizeNames(["TNT"])).toBe("TNT");
    expect(summarizeNames(["TBS", "tru TV"])).toBe("TBS and tru TV");
    expect(summarizeNames(["TNT", "TBS", "tru TV"])).toBe("TNT, TBS and tru TV");
    expect(summarizeNames(["Amazon Video", "Apple TV Store", "a", "b", "c", "d", "e"])).toBe("Amazon Video, Apple TV Store and 5 more");
  });
});
