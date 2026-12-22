import {test} from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {existsSync} from "node:fs";
import {fileURLToPath} from "node:url";

const base = fileURLToPath(new URL("../", import.meta.url));
const output = await build({absWorkingDir:base,entryPoints:["src/recoils/courses/index.ts"],bundle:true,format:"esm",platform:"node",write:false});
const {coursesData} = await import("data:text/javascript;base64,"+Buffer.from(output.outputFiles[0].text).toString("base64"));

test("all five stable course IDs are listed, with valid local artwork and categories",()=>{
  assert.deepEqual(coursesData.map(c=>c.id),[1,2,3,4,5]);
  for(const course of coursesData){
    assert.match(course.imageUrl,/^\/courses\/[a-z]+\.svg$/);
    assert(existsSync(base+"public"+course.imageUrl));
    assert(course.description.length>30);
    assert(["Разработка","Инфраструктура"].includes(course.category));
  }
});
test("every subsection is uniquely addressable and contains original learning material and an exercise",()=>{
  let count=0;
  for(const course of coursesData){
    const modules=new Set();
    for(const module of course.lessons){
      assert(!modules.has(module.id));modules.add(module.id);
      const subLessons=new Set();
      for(const lesson of module.subLessons){
        count++;
        assert(!subLessons.has(lesson.id));subLessons.add(lesson.id);
        assert(lesson.items[0].text.length>60);
        assert(lesson.exercise.task.length>10);
        assert(lesson.exercise.expected.length>10);
        assert(lesson.minutes>0);
        assert(new Set(lesson.items.map(i=>i.id)).size===lesson.items.length);
        assert(lesson.items.every(i=>!i.imageUrl&&!i.videoUrl));
      }
    }
  }
  assert.equal(count,41);
});
