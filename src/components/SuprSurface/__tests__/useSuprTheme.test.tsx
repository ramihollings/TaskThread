import React from 'react';
import {Text} from 'react-native';
import {render} from '@testing-library/react-native';
import {runInAction} from 'mobx';

import {useSuprTheme} from '../index';
import {ThreadPage} from '../../ThreadScaffold';
import {uiStore} from '../../../store/UIStore';
import {darkColors, lightColors} from '../../../theme/tokens/colors';

const Probe: React.FC<{mode?: 'dark' | 'light'}> = ({mode}) => {
  const t = useSuprTheme(mode);
  return (
    <Text testID="theme-probe">
      {`${t.mode}|${t.colors.background}|${t.colors.brand}|${t.colors.text}`}
    </Text>
  );
};

describe('canonical obsidian/champagne and warm neutral/bronze theme mapping', () => {
  const originalScheme = uiStore.colorScheme;

  afterEach(() => {
    runInAction(() => {
      uiStore.setColorScheme(originalScheme);
    });
  });

  it('maps useSuprTheme dark mode to obsidian background and champagne accent', () => {
    const view = render(<Probe mode="dark" />);
    expect(view.getByTestId('theme-probe').props.children).toBe(
      `dark|${darkColors.background}|${darkColors.primary}|${darkColors.text}`,
    );
    expect(darkColors.background).toBe('#0A0C10');
    expect(darkColors.primary).toBe('#FFE5B4');
  });

  it('maps useSuprTheme light mode to warm neutral background and bronze accent', () => {
    const view = render(<Probe mode="light" />);
    expect(view.getByTestId('theme-probe').props.children).toBe(
      `light|${lightColors.background}|${lightColors.primary}|${lightColors.text}`,
    );
    expect(lightColors.background).toBe('#FAF8F4');
    expect(lightColors.primary).toBe('#66502C');
  });

  it('renders ThreadPage with obsidian in dark mode and warm neutral in light mode', () => {
    runInAction(() => {
      uiStore.setColorScheme('dark');
    });
    const darkView = render(
      <ThreadPage testID="page" title="Tools">
        <Text>Body</Text>
      </ThreadPage>,
    );
    expect(darkView.getByTestId('page').props.style).toEqual(
      expect.arrayContaining([
        expect.objectContaining({backgroundColor: '#0A0C10'}),
      ]),
    );

    runInAction(() => {
      uiStore.setColorScheme('light');
    });
    const lightView = render(
      <ThreadPage testID="page" title="Tools">
        <Text>Body</Text>
      </ThreadPage>,
    );
    expect(lightView.getByTestId('page').props.style).toEqual(
      expect.arrayContaining([
        expect.objectContaining({backgroundColor: '#FAF8F4'}),
      ]),
    );
  });
});
