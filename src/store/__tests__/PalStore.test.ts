import {runInAction} from 'mobx';
import {palStore} from '../PalStore';
import {palRepository} from '../../repositories/PalRepository';
import type {Pal} from '../../types/pal';
import * as imageUtils from '../../utils/imageUtils';
import {LOOKIE_DEFAULT_MODEL} from '../builtinPalModels';
import {entryId, resolvePalForTopic} from '../onboarding/onboardingPals';

// Mock dependencies
jest.mock('../../repositories/PalRepository', () => ({
  palRepository: {
    getAllPals: jest.fn(),
    createPal: jest.fn(),
    updatePal: jest.fn(),
    deletePal: jest.fn(),
    getPalById: jest.fn(),
    checkAndMigrateFromJSON: jest.fn(),
    getLocalPals: jest.fn(),
  },
}));

jest.mock('../../utils/imageUtils', () => ({
  deletePalThumbnail: jest.fn(),
}));

// Mock MobX persist
jest.mock('mobx-persist-store', () => ({
  makePersistable: jest.fn(),
}));

describe('PalStore', () => {
  const mockPal: Pal = {
    type: 'local',
    id: 'test-pal-1',
    name: 'Test Pal',
    description: 'A test pal',
    systemPrompt: 'You are a helpful assistant.',
    originalSystemPrompt: 'You are a helpful assistant.',
    isSystemPromptChanged: false,
    useAIPrompt: false,
    parameters: {},
    parameterSchema: [],
    source: 'local',
    created_at: '2023-01-01T00:00:00Z',
    updated_at: '2023-01-01T00:00:00Z',
  };

  beforeEach(() => {
    jest.clearAllMocks();

    // Reset store state
    runInAction(() => {
      palStore.pals = [];
      palStore.isMigrating = false;
      palStore.migrationComplete = false;
    });

    // Setup default mocks
    (palRepository.getAllPals as jest.Mock).mockResolvedValue([]);
    (palRepository.checkAndMigrateFromJSON as jest.Mock).mockResolvedValue(
      undefined,
    );
  });

  describe('Initialization', () => {
    it('should initialize successfully', async () => {
      const mockPals = [mockPal];
      (palRepository.getAllPals as jest.Mock).mockResolvedValue(mockPals);

      // Create a new store instance to test initialization
      // eslint-disable-next-line no-new
      new (palStore.constructor as any)();

      // Wait for initialization to complete
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(palRepository.checkAndMigrateFromJSON).toHaveBeenCalled();
      expect(palRepository.getAllPals).toHaveBeenCalled();
    });

    it('should handle initialization errors gracefully', async () => {
      const error = new Error('Database error');
      (palRepository.getAllPals as jest.Mock).mockRejectedValue(error);

      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

      // Create a new store instance to test initialization
      // eslint-disable-next-line no-new
      new (palStore.constructor as any)();

      // Wait for initialization to complete
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(consoleSpy).toHaveBeenCalledWith(
        'Error loading pals from database:',
        error,
      );

      consoleSpy.mockRestore();
    });

    it('creates the Lookie pal from the offline constant without a network resolve', async () => {
      (palRepository.getAllPals as jest.Mock).mockResolvedValue([]);
      (palRepository.createPal as jest.Mock).mockImplementation(
        async (palData: any) => ({
          ...palData,
          id: 'lookie-id',
          created_at: 'now',
          updated_at: 'now',
        }),
      );

      // eslint-disable-next-line no-new
      new (palStore.constructor as any)();
      await new Promise(resolve => setTimeout(resolve, 100));

      const lookieCall = (palRepository.createPal as jest.Mock).mock.calls.find(
        call => call[0]?.name === 'Lookie',
      );

      expect(lookieCall).toBeDefined();
      expect(lookieCall![0].defaultModel).toBe(LOOKIE_DEFAULT_MODEL);
    });

    it('does not recreate the Lookie pal if one already exists', async () => {
      const existingLookie: Pal = {
        ...mockPal,
        id: 'existing-lookie',
        name: 'Lookie',
        capabilities: {video: true},
      } as Pal;
      (palRepository.getAllPals as jest.Mock).mockResolvedValue([
        existingLookie,
      ]);

      // eslint-disable-next-line no-new
      new (palStore.constructor as any)();
      await new Promise(resolve => setTimeout(resolve, 100));

      const lookieCreate = (
        palRepository.createPal as jest.Mock
      ).mock.calls.find(call => call[0]?.name === 'Lookie');
      expect(lookieCreate).toBeUndefined();
    });
  });

  describe('creative writing onboarding profile', () => {
    const writer = resolvePalForTopic('creative_writing');
    const legacy: Pal = {
      ...mockPal,
      name: 'Muse',
      description: writer.description,
      systemPrompt: writer.systemPrompt.replace(writer.name, 'Muse'),
      originalSystemPrompt: undefined,
      color: writer.color,
      capabilities: {},
      defaultModel: {...LOOKIE_DEFAULT_MODEL, id: entryId(writer.models[0])},
      greeting: {
        text: writer.greeting!.text.replace(writer.name, 'Muse'),
        suggestedPrompts: [...writer.greeting!.suggestedPrompts],
      },
    };

    const load = async (...profiles: Pal[]) => {
      (palRepository.getAllPals as jest.Mock).mockResolvedValueOnce([
        ...profiles,
        {...mockPal, id: 'pip', name: 'Pip'},
        {...mockPal, id: 'lookie', name: 'Lookie', capabilities: {video: true}},
      ]);
      await palStore.initialize();
    };

    it('updates only the original name, prompt and greeting, once', async () => {
      const changes = {
        name: writer.name,
        systemPrompt: writer.systemPrompt,
        greeting: writer.greeting,
      };
      const saved = {...legacy, ...changes};
      (palRepository.updatePal as jest.Mock).mockResolvedValueOnce(saved);
      await load(legacy);
      expect(palRepository.updatePal).toHaveBeenCalledWith(legacy.id, changes);
      expect(palStore.getPalById(legacy.id)).toEqual(saved);
      await load(palStore.getPalById(legacy.id)!);
      expect(palRepository.updatePal).toHaveBeenCalledTimes(1);
    });

    it.each<Partial<Pal>>([
      {source: 'novahub'},
      {updated_at: '2024-01-01T00:00:00Z'},
      {originalSystemPrompt: ''},
      {systemPrompt: legacy.systemPrompt + ' Write in French.'},
      {greeting: {...legacy.greeting!, suggestedPrompts: ['My prompt']}},
      {color: ['#000000', '#FFFFFF']},
      {parameters: {genre: 'poetry'}},
      {tags: ['personal']},
      {defaultModel: LOOKIE_DEFAULT_MODEL},
    ])('leaves a customized profile alone (case %#)', async overrides => {
      const edited = {...legacy, ...overrides};
      await load(edited);
      expect(palRepository.updatePal).not.toHaveBeenCalled();
      expect(palStore.getPalById(edited.id)).toEqual(edited);
    });

    it('skips ambiguous names and existing Writer profiles', async () => {
      await load(legacy, {...legacy, id: 'copy'});
      await load(legacy, {...mockPal, id: 'existing', name: writer.name});
      expect(palRepository.updatePal).not.toHaveBeenCalled();
      expect(palStore.getPalById(legacy.id)).toEqual(legacy);
    });

    it('keeps the profile available if the database update fails', async () => {
      const profile = {
        ...legacy,
        tags: [],
        categories: [],
        defaultModel: {...LOOKIE_DEFAULT_MODEL, isRulePreset: true},
      };
      const log = jest.spyOn(console, 'error').mockImplementation();
      (palRepository.updatePal as jest.Mock).mockResolvedValueOnce(null);
      await load(profile);
      log.mockRestore();
      expect(palRepository.updatePal).toHaveBeenCalledTimes(1);
      expect(palStore.getPalById(profile.id)).toEqual(profile);
      expect(palStore.migrationComplete).toBe(true);
    });
  });

  describe('Pip seeding', () => {
    const callInitializePipPal = async () =>
      (palStore as any).initializePipPal();

    beforeEach(() => {
      runInAction(() => {
        palStore.pals = [];
      });
      (palRepository.createPal as jest.Mock).mockImplementation(
        async (palData: any) => ({
          ...palData,
          id: `pip-${Math.random().toString(36).slice(2, 8)}`,
          created_at: '2026-05-26T00:00:00Z',
          updated_at: '2026-05-26T00:00:00Z',
        }),
      );
    });

    it('seeds Pip when absent', async () => {
      await callInitializePipPal();
      const pip = palStore.pals.find(
        p => p.name === 'Pip' && p.source === 'local',
      );
      expect(pip).toBeDefined();
      expect(pip?.type).toBe('local');
      expect(pip?.defaultModel).toBeUndefined();
      expect(palRepository.createPal).toHaveBeenCalledTimes(1);
    });

    it('is a no-op when Pip is already present', async () => {
      await callInitializePipPal();
      (palRepository.createPal as jest.Mock).mockClear();
      await callInitializePipPal();
      const pipCount = palStore.pals.filter(
        p => p.name === 'Pip' && p.source === 'local',
      ).length;
      expect(pipCount).toBe(1);
      expect(palRepository.createPal).not.toHaveBeenCalled();
    });

    it('preserves an existing Pip record (including defaultModel) on re-init', async () => {
      const boundModel = {
        id: 'some-bound-model',
        name: 'Some Bound Model',
      } as any;
      const existingPip: Pal = {
        ...mockPal,
        id: 'pip-existing',
        name: 'Pip',
        source: 'local',
        type: 'local',
        defaultModel: boundModel,
      } as any;
      runInAction(() => {
        palStore.pals = [existingPip];
      });

      await callInitializePipPal();

      const pip = palStore.pals.find(
        p => p.name === 'Pip' && p.source === 'local',
      );
      expect(pip).toBeDefined();
      expect(pip?.id).toBe('pip-existing');
      // defaultModel content is preserved across re-init (MobX wraps
      // observed objects in Proxies, so Object.is equality is brittle;
      // value equality verifies the field wasn't cleared or rewritten).
      expect(pip?.defaultModel).toEqual(boundModel);
      expect(palRepository.createPal).not.toHaveBeenCalled();
    });

    it('coexists with Lookie regardless of order (idempotent)', async () => {
      const lookie: Pal = {
        ...mockPal,
        id: 'lookie-1',
        name: 'Lookie',
        source: 'local',
        type: 'local',
        capabilities: {video: true},
      } as any;
      runInAction(() => {
        palStore.pals = [lookie];
      });

      await callInitializePipPal();
      await callInitializePipPal();

      const names = palStore.pals.map(p => p.name).sort();
      expect(names).toEqual(['Lookie', 'Pip']);
    });
  });

  describe('Core CRUD Operations', () => {
    describe('createPal', () => {
      it('should create a new pal successfully', async () => {
        const newPalData = {
          name: 'New Test Pal',
          description: 'A new test pal',
          systemPrompt: 'You are a helpful assistant.',
          originalSystemPrompt: 'You are a helpful assistant.',
          isSystemPromptChanged: false,
          useAIPrompt: false,
          parameters: {},
          parameterSchema: [],
          source: 'local' as const,
          type: 'local' as const,
        };

        const createdPal = {...newPalData, ...mockPal};
        (palRepository.createPal as jest.Mock).mockResolvedValue(createdPal);

        const result = await palStore.createPal(newPalData);

        expect(palRepository.createPal).toHaveBeenCalledWith(newPalData);
        expect(result).toEqual(createdPal);
        expect(palStore.pals).toContainEqual(createdPal);
      });

      it('should handle creation errors', async () => {
        const error = new Error('Creation failed');
        (palRepository.createPal as jest.Mock).mockRejectedValue(error);

        const newPalData = {
          name: 'New Test Pal',
          systemPrompt: 'You are a helpful assistant.',
          originalSystemPrompt: 'You are a helpful assistant.',
          isSystemPromptChanged: false,
          useAIPrompt: false,
          parameters: {},
          parameterSchema: [],
          source: 'local' as const,
          type: 'local' as const,
        };

        await expect(palStore.createPal(newPalData)).rejects.toThrow(
          'Creation failed',
        );
        expect(palStore.pals).not.toContain(
          expect.objectContaining({name: 'New Test Pal'}),
        );
      });
    });

    describe('updatePal', () => {
      beforeEach(() => {
        runInAction(() => {
          palStore.pals = [mockPal];
        });
      });

      it('should update an existing pal successfully', async () => {
        const updates = {
          name: 'Updated Pal Name',
          description: 'Updated description',
        };
        const updatedPal = {
          ...mockPal,
          ...updates,
          updated_at: '2023-01-02T00:00:00Z',
        };

        (palRepository.updatePal as jest.Mock).mockResolvedValue(updatedPal);

        await palStore.updatePal(mockPal.id, updates);

        expect(palRepository.updatePal).toHaveBeenCalledWith(
          mockPal.id,
          updates,
        );
        expect(palStore.pals[0]).toEqual(updatedPal);
      });

      it('should handle update errors', async () => {
        const error = new Error('Update failed');
        (palRepository.updatePal as jest.Mock).mockRejectedValue(error);

        await expect(
          palStore.updatePal(mockPal.id, {name: 'Updated'}),
        ).rejects.toThrow('Update failed');
      });

      it('should handle case when updated pal is not returned', async () => {
        (palRepository.updatePal as jest.Mock).mockResolvedValue(null);

        await expect(
          palStore.updatePal(mockPal.id, {name: 'Updated'}),
        ).rejects.toThrow('Failed to update pal - no updated pal returned');
      });
    });

    describe('deletePal', () => {
      beforeEach(() => {
        runInAction(() => {
          palStore.pals = [mockPal];
        });
      });

      it('should delete a pal successfully', async () => {
        (palRepository.deletePal as jest.Mock).mockResolvedValue(true);
        (imageUtils.deletePalThumbnail as jest.Mock).mockResolvedValue(
          undefined,
        );

        await palStore.deletePal(mockPal.id);

        expect(palRepository.deletePal).toHaveBeenCalledWith(mockPal.id);
        expect(palStore.pals).not.toContain(mockPal);
      });

      it('should handle deletion errors gracefully', async () => {
        const error = new Error('Deletion failed');
        (palRepository.deletePal as jest.Mock).mockRejectedValue(error);

        const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

        // Should not throw, but should log error
        await palStore.deletePal(mockPal.id);

        expect(consoleSpy).toHaveBeenCalledWith('Error deleting pal:', error);
        expect(palStore.pals).toContainEqual(mockPal); // Should still be there

        consoleSpy.mockRestore();
      });
    });
  });

  describe('Utility Methods', () => {
    beforeEach(() => {
      runInAction(() => {
        palStore.pals = [
          mockPal,
          {
            ...mockPal,
            id: 'video-pal',
            name: 'Video Pal',
            capabilities: {video: true},
          },
        ];
      });
    });

    it('should get video pals', () => {
      const videoPals = palStore.getVideoPals();
      expect(videoPals).toHaveLength(1);
      expect(videoPals[0].id).toBe('video-pal');
    });

    it('should get all pals', () => {
      const allPals = palStore.getAllPals();
      expect(allPals).toHaveLength(2);
    });

    it('should get local pals', () => {
      const localPals = palStore.getLocalPals();
      expect(localPals).toHaveLength(2);
      expect(localPals[0].id).toBe('test-pal-1');
    });
  });
});
