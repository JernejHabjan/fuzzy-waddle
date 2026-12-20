import { IdComponent } from "./id-component";

describe("IdComponent", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("generates an actor UUID v4 from Web Crypto", () => {
    const getRandomValues = jest.spyOn(globalThis.crypto, "getRandomValues");

    const component = new IdComponent();

    expect(getRandomValues).toHaveBeenCalledWith(expect.any(Uint8Array));
    expect(component.id).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  });
});
