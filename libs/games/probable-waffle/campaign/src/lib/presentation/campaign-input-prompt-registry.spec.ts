import {
  CampaignInputPromptRegistry,
  createDefaultCampaignInputPromptRegistry,
  DEFAULT_CAMPAIGN_INPUT_PROMPTS
} from "./campaign-input-prompt-registry";

describe("CampaignInputPromptRegistry", () => {
  it("registers every foundational semantic action and rejects duplicates", () => {
    const registry = createDefaultCampaignInputPromptRegistry();
    expect(registry.actions()).toEqual(DEFAULT_CAMPAIGN_INPUT_PROMPTS.map((prompt) => prompt.action).sort());
    expect(registry.actions()).toEqual(
      expect.arrayContaining(["command.move", "command.attackMove", "command.attackDirect", "selection.subgroup"])
    );

    const duplicate = new CampaignInputPromptRegistry();
    duplicate.register(DEFAULT_CAMPAIGN_INPUT_PROMPTS[0]!);
    expect(() => duplicate.register(DEFAULT_CAMPAIGN_INPUT_PROMPTS[0]!)).toThrow("already registered");
  });

  it("keeps attack-move and direct-attack distinct and omits keyboard/mouse terms in touch copy", () => {
    const registry = createDefaultCampaignInputPromptRegistry();
    const attackMove = registry.resolve("command.attackMove", "keyboard-mouse");
    const attackDirect = registry.resolve("command.attackDirect", "keyboard-mouse");
    const subgroup = registry.resolve("selection.subgroup", "keyboard-mouse");

    expect(attackMove.text).toContain("attack-move");
    expect(attackMove.text).toContain("A");
    expect(attackDirect.text).toContain("Right-click");
    expect(attackDirect.text).not.toBe(attackMove.text);
    expect(subgroup.text).toContain("Tab");
    expect(subgroup.text).toContain("portrait");

    for (const action of registry.actions()) {
      const touchPrompt = registry.resolve(action, "touch");
      expect(touchPrompt.text).not.toMatch(/\b(left-click|right-click|press|tab|arrow keys)\b/i);
      expect(registry.resolve(action, "keyboard-mouse", true).collapsed).toBe(true);
    }
  });
});
