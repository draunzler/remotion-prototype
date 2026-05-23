import { Composition } from "remotion";
import { MyVideo } from "./MyVideo";
import { VideoWithEffects, type VideoWithEffectsProps } from "./VideoWithEffects";
import { ImageWithEffects, type ImageWithEffectsProps } from "./ImageWithEffects";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="MyVideo"
        component={MyVideo}
        durationInFrames={150}
        fps={30}
        width={1280}
        height={720}
      />
      <Composition
        id="VideoWithEffects"
        component={VideoWithEffects}
        durationInFrames={150}
        fps={30}
        width={1280}
        height={720}
        defaultProps={{
          src: "",
          effects: {},
        }}
      />
      <Composition
        id="ImageWithEffects"
        component={ImageWithEffects}
        durationInFrames={150}
        fps={30}
        width={1280}
        height={720}
        defaultProps={{
          src: "",
          effects: {},
        }}
      />
    </>
  );
};
